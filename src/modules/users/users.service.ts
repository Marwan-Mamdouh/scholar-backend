import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const runFile = promisify(execFile);
// Resolve from the app root so the Python files are available to both dev and dist builds.
const parserDirectory = path.resolve("src/modules/users/cv_parser");
const python = process.platform === "win32"
	? path.join(parserDirectory, ".venv", "Scripts", "python.exe")
	: path.join(parserDirectory, ".venv", "bin", "python");

const parserErrors: Record<string, { status: number; message: string }> = {
	UNSUPPORTED_FILE_TYPE: { status: 422, message: "Choose a PDF or DOCX CV." },
	EMPTY_FILE: { status: 422, message: "The CV file is empty." },
	FILE_TOO_LARGE: { status: 422, message: "The CV exceeds the parser's file size limit." },
	CORRUPTED_FILE: { status: 422, message: "The CV appears to be damaged. Try another copy." },
	DOCUMENT_EXTRACTION_FAILED: { status: 422, message: "No readable text was found. Try a text-based PDF or DOCX." },
	CV_TEXT_TOO_LONG: { status: 422, message: "This CV has too much text. Try a shorter version." },
	AI_NOT_CONFIGURED: { status: 503, message: "CV autofill is unavailable. You can fill in your profile manually." },
	CV_PARSE_TIMEOUT: { status: 504, message: "Reading the CV took too long. Try again or choose a shorter CV." },
	FILE_NOT_FOUND: { status: 400, message: "Choose a CV file to upload." },
	INVALID_ARGUMENTS: { status: 400, message: "Choose a CV file to upload." },
	CV_PARSING_FAILED: { status: 502, message: "We couldn't read details from this CV. Try again or fill in your profile manually." },
	OUTPUT_VALIDATION_FAILED: { status: 502, message: "We couldn't read details from this CV. Try again or fill in your profile manually." },
	CV_PARSE_FAILED: { status: 502, message: "We couldn't read details from this CV. Try again or fill in your profile manually." },
	INTERNAL_ERROR: { status: 502, message: "We couldn't read details from this CV. Try again or fill in your profile manually." },
};

function parseFailure(code: unknown, detail?: string) {
	const known = typeof code === "string" && Object.hasOwn(parserErrors, code) ? code : "CV_PARSE_FAILED";
	if (detail) console.error(`[cv_parser] ${known}: ${detail.slice(0, 2000)}`);
	else console.error(`[cv_parser] ${known}`);
	return { success: false as const, code: known, ...parserErrors[known]! };
}

function decodeOutput(stdout: string) {
	try {
		const output = JSON.parse(stdout);
		if (output?.success === true && output.data && typeof output.data === "object" && !Array.isArray(output.data)) {
			return { success: true as const, data: output.data as Record<string, unknown> };
		}
		return parseFailure(output?.error?.code, output?.error?.message);
	} catch {
		return parseFailure("CV_PARSE_FAILED");
	}
}

export async function parseCv(buffer: Buffer, name: string) {
	const tempDirectory = await mkdtemp(path.join(tmpdir(), "scholar-cv-"));
	try {
		const cv = path.join(tempDirectory, "cv" + path.extname(name).toLowerCase());
		await writeFile(cv, buffer, { mode: 0o600 });

		const { stdout } = await runFile(python, ["parse_cv.py", cv], {
			cwd: parserDirectory,
			// The frontend's API proxy times out after 30 seconds.
			timeout: 25_000,
			killSignal: "SIGKILL",
			maxBuffer: 2 * 1024 * 1024,
		});
		return decodeOutput(stdout);
	} catch (cause) {
		const error = cause as NodeJS.ErrnoException & { killed?: boolean; stdout?: string; stderr?: string };
		if (error.killed) return parseFailure("CV_PARSE_TIMEOUT");
		if (error.code === "ENOENT") return parseFailure("AI_NOT_CONFIGURED", `Python executable not found at ${python}`);
		// The CLI prints structured failures to stdout before exiting with code 1.
		if (typeof error.stdout === "string" && error.stdout.trim()) {
			const result = decodeOutput(error.stdout);
			if (result.success === false && typeof error.stderr === "string" && error.stderr.trim()) {
				console.error(`[cv_parser] stderr: ${error.stderr.trim().slice(0, 2000)}`);
			}
			return result;
		}
		return parseFailure("CV_PARSE_FAILED", typeof error.stderr === "string" ? error.stderr : error.message);
	} finally {
		await rm(tempDirectory, { recursive: true, force: true }).catch(() => {
			console.error("Could not remove temporary CV files");
		});
	}
}
