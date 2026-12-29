// Bugs found in the bug hunt of 30 Dec 2026 (see docs/DECISIONS.md).
import { afterEach, describe, expect, it, vi } from "vitest";
import { execFileSync, spawnSync } from "child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { api } from "@/lib/client";
import { changeText } from "@/modules/email/reports";
import { JOB_NAMES } from "@/modules/watchdog/job-names";

describe("an answer that is cut off by bad internet", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (r: Response) => vi.stubGlobal("fetch", async () => r);
  const cut = () =>
    new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode('{"batch":'));
          c.error(new TypeError("network error"));
        },
      }),
    );
  it("is a problem with the connection, not an empty good answer", async () => {
    answer(cut());
    await expect(api("/batches/1")).rejects.toMatchObject({ status: 0, message: /No connection/ });
  });
  it("the login page of a hotel Wi-Fi is not a good answer too", async () => {
    answer(new Response("<html>Please log in to the Wi-Fi</html>"));
    await expect(api("/batches/1")).rejects.toMatchObject({ status: 0 });
  });
  it("a good answer, an empty answer and an error work as before", async () => {
    answer(Response.json({ a: 1 }));
    await expect(api("/x")).resolves.toEqual({ a: 1 });
    answer(new Response(""));
    await expect(api("/x")).resolves.toEqual({});
    answer(Response.json({ error: "No." }, { status: 400 }));
    await expect(api("/x")).rejects.toMatchObject({ status: 400, message: "No." });
    answer(new Response("Bad gateway", { status: 502 }));
    await expect(api("/x")).rejects.toMatchObject({ status: 502, message: /Something went wrong/ });
  });
});

describe("report by email: compared with before", () => {
  it("less is never called more", () => {
    expect(changeText(-500, 10, "yesterday", "percent").text).toContain("Less than yesterday");
    expect(changeText(500, 0, "yesterday", "percent").text).toContain("More than yesterday");
  });
});

/** A folder with pretend programs. Each one is a few lines of shell. */
function fakeTools(tools: Record<string, string>) {
  const d = mkdtempSync(join(tmpdir(), "hunt6-"));
  mkdirSync(join(d, "bin"));
  for (const [name, text] of Object.entries(tools)) {
    writeFileSync(join(d, "bin", name), `#!/bin/bash\n${text.replaceAll("@", d)}\n`);
    chmodSync(join(d, "bin", name), 0o755);
  }
  return { d, PATH: `${join(d, "bin")}:${process.env.PATH}` };
}

describe("daily backup: a photo is added while the photos are copied", () => {
  const run = (tarCode: number) => {
    const { d, PATH } = fakeTools({
      pg_dump: "echo data",
      pg_restore: "exit 0",
      tar: `echo photos > "$2"; exit ${tarCode}`,
    });
    for (const x of ["backups", "uploads"]) mkdirSync(join(d, x));
    writeFileSync(join(d, "uploads", "a.jpg"), "x");
    execFileSync("sh", ["docker/backup.sh"], {
      stdio: "ignore",
      env: {
        ...process.env,
        PATH,
        ONCE: "1",
        BACKUP_DIR: join(d, "backups"),
        COPY_TO_FOLDER: "",
        COPY_BUCKET: "",
        UPLOADS_DIRS: join(d, "uploads"),
        DATABASES: "cargoms",
      },
    });
    return JSON.parse(readFileSync(join(d, "backups", "last-backup.json"), "utf8")) as { ok: boolean };
  };
  it("the backup is good (1 is only a warning)", () => expect(run(1).ok).toBe(true));
  it("a real problem is still a problem", () => expect(run(2).ok).toBe(false));
});

describe("update after stop.bat (the boxes are gone, the data is not)", () => {
  /** Runs update.sh with a pretend Docker. The backup fails on purpose, so we see if it was tried. */
  const run = (hasData: boolean) => {
    const { d, PATH } = fakeTools({
      docker: `echo "$*" >> "@/docker.log"
case "$*" in
  *" config --quiet"*) exit 0;;
  *" config"*) echo "name: cargoms";;
  *"volume inspect cargoms_dbdata"*) exit ${hasData ? 0 : 1};;
  *"/backup.sh"*) echo "BACKUP FAILED"; exit 1;;
  *" build "*) exit 1;;
esac
exit 0`,
      flock: "exit 0",
      sleep: "exit 0",
    });
    const git = (dir: string, ...a: string[]) =>
      execFileSync(
        "git",
        ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a],
        { stdio: "ignore" },
      );
    const far = join(d, "far");
    const here = join(d, "here");
    mkdirSync(far);
    cpSync("update.sh", join(far, "update.sh"));
    writeFileSync(join(far, "docker-compose.yml"), "services: {}\n");
    git(far, "init", "-q", "-b", "main");
    git(far, "add", "-A");
    git(far, "commit", "-qm", "one");
    execFileSync("git", ["clone", "-q", far, here], { stdio: "ignore" });
    writeFileSync(join(far, "new.txt"), "new");
    git(far, "add", "-A");
    git(far, "commit", "-qm", "two");
    const r = spawnSync("bash", ["update.sh"], {
      cwd: here,
      encoding: "utf8",
      env: { ...process.env, PATH, UPDATE_MIN_GB: "0", UPDATE_WAIT: "1", UPDATE_CLOSE_WAIT: "0" },
    });
    return { text: r.stdout + r.stderr, code: r.status, isNew: existsSync(join(here, "new.txt")) };
  };
  it("there is data: no backup means no update", () => {
    const r = run(true);
    expect(r.text).toContain("The backup did not work. Nothing was changed.");
    expect(r).toMatchObject({ code: 1, isNew: false });
  });
  it("the very first start: there is nothing to copy, so it goes on", () => {
    expect(run(false).text).not.toContain("backup did not work");
  });
});

describe("Watchdog page", () => {
  it("every background job has an easy name", () => {
    const code = ["src/modules/jobs.ts", "src/modules/jobs-extra.ts"].map((f) => readFileSync(f, "utf8")).join("\n");
    const jobs = [...code.matchAll(/name: "([a-z]+\.[a-z_]+)"/g)].map((m) => m[1]);
    expect(jobs.length).toBeGreaterThan(10);
    expect(jobs.filter((j) => !JOB_NAMES[j])).toEqual([]);
  });
});
