from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from zoo_service.schemas import (
    DownloadSkillsRequest,
    DownloadSkillsResponse,
    GitSubmission,
    PingResponse,
    ProposeSubmissionRequest,
    ProposeSubmissionResponse,
    ProjectContextInitRequest,
    ProjectContextInitResponse,
    ReviewActionResponse,
    SkillBlobResponse,
    SkillSummary,
    SkillTreeEntry,
    SkillTreeResponse,
    SyncSkillsRequest,
    SyncSkillsResponse,
)

MAX_BLOB_BYTES = 524_288

STUB_SKILLS: list[SkillSummary] = [
    SkillSummary(
        name="Entry Skill",
        slug="entry-skill",
        description="Bootstrap agent context when starting a new project.",
        git_ref="main@abc1234",
    ),
    SkillSummary(
        name="Code Review",
        slug="code-review",
        description="Lightweight review checklist for skill changes.",
        git_ref="main@def5678",
    ),
]

STUB_SUBMISSIONS: list[GitSubmission] = [
    GitSubmission(
        id="sub-001",
        kind="pr",
        skill_name="entry-skill",
        branch="tune/entry-skill-welcome",
        base_branch="main",
        head_commit_sha="c0ffee1",
        status="open",
        title="Refine entry skill onboarding copy",
    ),
]

# In-memory fixture: skill slug -> resolved sha prefix -> tree + blobs
RESOLVED_SHA = "abc1234567890abcdef"

SKILL_TREES: dict[str, dict[str, list[tuple[str, str, Optional[int], str]]]] = {
    "entry-skill": {
        "": [
            ("SKILL.md", "file", 128, "blob111"),
            ("scripts", "dir", None, "tree222"),
        ],
        "scripts": [
            ("run.sh", "file", 64, "blob333"),
        ],
    },
    "code-review": {
        "": [
            ("CHECKLIST.md", "file", 96, "blob444"),
        ],
    },
}

SKILL_BLOBS: dict[str, dict[str, tuple[str, str, str]]] = {
    "entry-skill": {
        "SKILL.md": (
            "# Entry Skill\n\nBootstrap agent context for new projects.\n",
            "text/markdown",
            "markdown",
        ),
        "scripts/run.sh": (
            "#!/bin/bash\nset -euo pipefail\necho \"entry skill runner\"\n",
            "text/x-shellscript",
            "shell",
        ),
    },
    "code-review": {
        "CHECKLIST.md": (
            "# Code Review\n\n- [ ] Skill wording\n- [ ] Examples run\n",
            "text/markdown",
            "markdown",
        ),
    },
}


def get_ping() -> PingResponse:
    return PingResponse(timestamp=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"))


def list_skills() -> list[SkillSummary]:
    return list(STUB_SKILLS)


def get_skill(slug: str) -> Optional[SkillSummary]:
    return next((s for s in STUB_SKILLS if s.slug == slug), None)


def resolve_git_ref(git_ref: str, skill: SkillSummary) -> str:
    """Stub: map gitRef to fixture commit sha."""
    if git_ref.split("@")[-1][:7] in skill.git_ref.split("@")[-1][:7] or git_ref == skill.git_ref:
        return RESOLVED_SHA
    return RESOLVED_SHA


def init_project_context(body: ProjectContextInitRequest) -> ProjectContextInitResponse:
    return ProjectContextInitResponse(
        project_name=body.project_name,
        entry_skill_slug=body.entry_skill_slug,
        context_branch=f"project/{body.project_name}/context",
        message="Stub: would create a Git branch and seed entry skill files.",
    )


def download_skills(body: DownloadSkillsRequest) -> DownloadSkillsResponse:
    if body.all:
        targets = STUB_SKILLS
    elif body.name:
        targets = [s for s in STUB_SKILLS if s.slug == body.name or s.name == body.name]
    else:
        return DownloadSkillsResponse(
            downloaded=[],
            git_refs={},
            message="Specify all=true or name=<skill>.",
        )

    if not targets:
        return DownloadSkillsResponse(
            downloaded=[],
            git_refs={},
            message="Specify all=true or name=<skill>.",
        )

    return DownloadSkillsResponse(
        downloaded=[s.slug for s in targets],
        git_refs={s.slug: s.git_ref for s in targets},
        message="Stub: would git sparse-checkout / archive skills at pinned refs.",
    )


def sync_skills(body: SyncSkillsRequest) -> SyncSkillsResponse:
    if body.names:
        synced = [s.slug for s in STUB_SKILLS if s.slug in body.names]
    else:
        synced = [s.slug for s in STUB_SKILLS]
    return SyncSkillsResponse(
        synced=synced,
        message="Stub: would git fetch && merge latest skill library refs.",
    )


def propose_submission(body: ProposeSubmissionRequest) -> ProposeSubmissionResponse:
    submission = GitSubmission(
        id=f"sub-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
        kind="pr",
        skill_name=body.skill_name,
        branch=body.branch,
        base_branch=body.base_branch or "main",
        head_commit_sha="deadbeef",
        status="open",
        title=body.title,
    )
    STUB_SUBMISSIONS.append(submission)
    return ProposeSubmissionResponse(
        submission=submission,
        message="Stub: would open a PR/MR from branch to base with Git history.",
    )


def list_submissions() -> list[GitSubmission]:
    return list(STUB_SUBMISSIONS)


def get_submission(submission_id: str) -> Optional[GitSubmission]:
    return next((s for s in STUB_SUBMISSIONS if s.id == submission_id), None)


def accept_submission(submission_id: str) -> ReviewActionResponse:
    submission = get_submission(submission_id)
    if not submission:
        raise KeyError("Submission not found")
    submission.status = "merged"
    return ReviewActionResponse(
        submission=submission,
        message="Stub: would git merge submission branch into base.",
    )


def fork_submission(submission_id: str) -> ReviewActionResponse:
    submission = get_submission(submission_id)
    if not submission:
        raise KeyError("Submission not found")
    submission.status = "forked"
    return ReviewActionResponse(
        submission=submission,
        message="Stub: would create a fork (new remote/branch) from submission head.",
    )


def skill_tree(slug: str, git_ref: str, path: str, recursive: bool = False) -> SkillTreeResponse:
    _ = recursive  # stub: single-level listing only for now
    skill = get_skill(slug)
    if not skill:
        raise LookupError("skill")
    resolved = resolve_git_ref(git_ref, skill)
    trees = SKILL_TREES.get(slug, {})
    norm = path.strip("/")
    if norm not in trees:
        raise LookupError("path")
    entries: list[SkillTreeEntry] = []
    for name, kind, size, obj_sha in trees[norm]:
        rel = f"{norm}/{name}".strip("/") if norm else name
        entries.append(
            SkillTreeEntry(
                name=name,
                path=rel,
                type="dir" if kind == "dir" else "file",
                size_bytes=size,
                object_sha=obj_sha,
            )
        )
    return SkillTreeResponse(
        slug=slug,
        git_ref=git_ref,
        resolved_commit_sha=resolved,
        path=norm,
        entries=entries,
    )


def skill_blob(slug: str, git_ref: str, path: str, encoding: str = "utf-8") -> SkillBlobResponse:
    skill = get_skill(slug)
    if not skill:
        raise LookupError("skill")
    resolved = resolve_git_ref(git_ref, skill)
    blobs = SKILL_BLOBS.get(slug, {})
    norm = path.strip("/")
    if norm not in blobs:
        raise LookupError("path")
    text, content_type, language = blobs[norm]
    raw = text.encode("utf-8")
    truncated = len(raw) > MAX_BLOB_BYTES
    chunk = raw[:MAX_BLOB_BYTES]
    if encoding == "base64":
        import base64

        content = base64.b64encode(chunk).decode("ascii")
        enc: str = "base64"
    else:
        content = chunk.decode("utf-8", errors="replace")
        enc = "utf-8"
    return SkillBlobResponse(
        slug=slug,
        git_ref=git_ref,
        resolved_commit_sha=resolved,
        path=norm,
        content=content,
        encoding=enc,  # type: ignore[arg-type]
        content_type=content_type,
        language=language,
        size_bytes=len(raw),
        truncated=truncated,
        max_bytes=MAX_BLOB_BYTES,
    )
