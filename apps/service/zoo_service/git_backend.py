from __future__ import annotations

import json
import mimetypes
import time
from pathlib import Path
from typing import Optional

from git import BadName, Repo
from git.exc import GitCommandError

from zoo_service.config import (
    DEFAULT_BRANCH,
    SKILLS_PREFIX,
    GitConfigError,
    GitOperationError,
    git_dir,
)
from zoo_service.schemas import (
    DownloadSkillsRequest,
    DownloadSkillsResponse,
    GitSubmission,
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

LANG_BY_EXT = {
    ".md": "markdown",
    ".py": "python",
    ".sh": "shell",
    ".ts": "typescript",
    ".json": "json",
    ".yaml": "yaml",
    ".yml": "yaml",
}


def open_repo() -> Repo:
    path = git_dir()
    try:
        return Repo(str(path))
    except Exception as exc:  # noqa: BLE001
        raise GitConfigError(f"Failed to open Git repo: {exc}") from exc


def _default_branch(repo: Repo) -> str:
    """Catalog default branch — prefer ZOO_DEFAULT_BRANCH, not current HEAD (shared repo safe)."""
    for candidate in (DEFAULT_BRANCH, "main", "master"):
        if candidate in repo.references or f"refs/heads/{candidate}" in repo.references:
            return candidate
    try:
        ref = repo.head.reference
        name = ref.name
        if name.startswith("refs/heads/"):
            return name.removeprefix("refs/heads/")
        return name
    except (TypeError, ValueError):
        raise GitOperationError(
            "Cannot determine default branch", "GIT_REMOTE_UNAVAILABLE"
        )


def resolve_ref(repo: Repo, git_ref: str) -> tuple[str, str]:
    """
    Resolve gitRef to (full_sha, canonical_git_ref).
    Supports: branch, tag, full sha, branch@shortSha
    """
    branch_part = git_ref
    short_hint: Optional[str] = None
    if "@" in git_ref:
        branch_part, short_hint = git_ref.rsplit("@", 1)

    try:
        commit = repo.commit(branch_part)
    except BadName as exc:
        raise GitOperationError(
            f"Unknown git ref: {git_ref}", "GIT_REMOTE_UNAVAILABLE"
        ) from exc

    full_sha = commit.hexsha
    if short_hint and not full_sha.startswith(short_hint):
        raise GitOperationError(
            f"gitRef short sha '{short_hint}' does not match resolved commit",
            "INVALID_REQUEST",
        )

    branch_name = (
        branch_part if branch_part in repo.references else _default_branch(repo)
    )
    canonical = f"{branch_name}@{full_sha[:7]}"
    return full_sha, canonical


def skill_root_prefix(skill_path: str) -> str:
    return f"{SKILLS_PREFIX}/{skill_path}"


def _display_name(slug: str) -> str:
    return slug.replace("-", " ").title()


def _first_heading(raw: str, slug: str) -> str:
    lines = raw.splitlines()
    index = 0
    if lines and lines[0].strip() == "---":
        index = 1
        while index < len(lines) and lines[index].strip() != "---":
            index += 1
        index += 1
    for line in lines[index:]:
        stripped = line.strip()
        if stripped.startswith("#"):
            heading = stripped.lstrip("#").strip()
            if heading:
                return heading
    return _display_name(slug)


def _read_skill_description(
    repo: Repo, commit_sha: str, skill_path: str, slug: str
) -> str:
    try:
        raw = repo.git.show(f"{commit_sha}:{skill_root_prefix(skill_path)}/SKILL.md")
    except GitCommandError:
        return _display_name(slug)
    return _first_heading(raw, slug) if raw else _display_name(slug)


def _iter_skill_markdown(tree, prefix: str = "") -> list[str]:
    found: list[str] = []
    for entry in tree:
        rel = f"{prefix}/{entry.name}" if prefix else entry.name
        if entry.type == "blob" and entry.name == "SKILL.md":
            found.append(rel)
        elif entry.type == "tree":
            found.extend(_iter_skill_markdown(entry, rel))
    return found


def _locate_skill(markdown_rel: str) -> Optional[tuple[str, str, Optional[str]]]:
    """Return (slug, path, category) for a SKILL.md path relative to the skills prefix."""
    if not markdown_rel.endswith("/SKILL.md"):
        return None
    skill_path = markdown_rel[: -len("/SKILL.md")]
    if not skill_path or skill_path.endswith("/") or ".." in skill_path.split("/"):
        return None
    slug = skill_path.rsplit("/", 1)[-1]
    if not slug or slug in {".", ".."}:
        return None
    category = skill_path[: -(len(slug) + 1)] if "/" in skill_path else None
    return slug, skill_path, category or None


def discover_skills(repo: Repo, ref: Optional[str] = None) -> list[SkillSummary]:
    branch = ref or _default_branch(repo)
    full_sha, canonical_base = resolve_ref(repo, branch)
    commit = repo.commit(full_sha)
    try:
        skills_tree = commit.tree / SKILLS_PREFIX
    except KeyError as exc:
        raise GitOperationError(
            f"Repository has no '{SKILLS_PREFIX}/' tree at {canonical_base}",
            "GIT_REMOTE_UNAVAILABLE",
        ) from exc

    seen: dict[str, str] = {}
    summaries: list[SkillSummary] = []
    for rel in _iter_skill_markdown(skills_tree):
        located = _locate_skill(rel)
        if not located:
            continue
        slug, skill_path, category = located
        previous = seen.get(slug)
        if previous:
            raise GitOperationError(
                f"Duplicate skill slug {slug!r} at {previous!r} and {skill_path!r}",
                "INVALID_REQUEST",
            )
        seen[slug] = skill_path
        summaries.append(
            SkillSummary(
                name=_display_name(slug),
                slug=slug,
                description=_read_skill_description(repo, full_sha, skill_path, slug),
                git_ref=f"{branch}@{full_sha[:7]}",
                path=skill_path,
                category=category,
            )
        )
    summaries.sort(key=lambda s: s.slug)
    return summaries


def list_skills() -> list[SkillSummary]:
    repo = open_repo()
    return discover_skills(repo)


def get_skill(slug: str) -> Optional[SkillSummary]:
    for skill in list_skills():
        if skill.slug == slug:
            return skill
    return None


def _skill_path_in_repo(skill_path: str, rel_path: str) -> str:
    rel = rel_path.strip("/")
    root = skill_root_prefix(skill_path)
    return f"{root}/{rel}" if rel else root


def skill_tree(
    slug: str, git_ref: str, path: str, recursive: bool = False
) -> SkillTreeResponse:
    _ = recursive
    repo = open_repo()
    skill = get_skill(slug)
    if not skill:
        raise LookupError("skill")
    full_sha, _ = resolve_ref(repo, git_ref)
    commit = repo.commit(full_sha)
    norm = path.strip("/")
    try:
        if norm:
            tree = commit.tree / _skill_path_in_repo(skill.path, norm)
        else:
            tree = commit.tree / skill_root_prefix(skill.path)
    except KeyError as exc:
        raise LookupError("path") from exc

    if tree.type != "tree":
        raise LookupError("path")

    norm = path.strip("/")
    entries: list[SkillTreeEntry] = []
    for item in tree:
        name = item.name
        rel = f"{norm}/{name}".strip("/") if norm else name
        if item.type == "tree":
            entries.append(
                SkillTreeEntry(name=name, path=rel, type="dir", object_sha=item.hexsha)
            )
        else:
            entries.append(
                SkillTreeEntry(
                    name=name,
                    path=rel,
                    type="file",
                    size_bytes=item.size,
                    object_sha=item.hexsha,
                )
            )
    entries.sort(key=lambda e: (e.type != "dir", e.name))
    return SkillTreeResponse(
        slug=slug,
        git_ref=git_ref,
        resolved_commit_sha=full_sha,
        path=norm,
        entries=entries,
    )


def _guess_language(path: str) -> Optional[str]:
    ext = Path(path).suffix.lower()
    return LANG_BY_EXT.get(ext)


def skill_blob(
    slug: str, git_ref: str, path: str, encoding: str = "utf-8"
) -> SkillBlobResponse:
    repo = open_repo()
    skill = get_skill(slug)
    if not skill:
        raise LookupError("skill")
    full_sha, _ = resolve_ref(repo, git_ref)
    repo_path = _skill_path_in_repo(skill.path, path)
    try:
        blob = repo.commit(full_sha).tree / repo_path
    except KeyError as exc:
        raise LookupError("path") from exc
    if blob.type != "blob":
        raise LookupError("path")

    raw = blob.data_stream.read()
    truncated = len(raw) > MAX_BLOB_BYTES
    chunk = raw[:MAX_BLOB_BYTES]
    content_type = mimetypes.guess_type(path)[0] or "application/octet-stream"

    if encoding == "base64":
        import base64

        content = base64.b64encode(chunk).decode("ascii")
        enc: str = "base64"
    else:
        if b"\x00" in chunk[:8192]:
            import base64

            content = base64.b64encode(chunk).decode("ascii")
            enc = "base64"
            content_type = "application/octet-stream"
        else:
            content = chunk.decode("utf-8", errors="replace")
            enc = "utf-8"

    return SkillBlobResponse(
        slug=slug,
        git_ref=git_ref,
        resolved_commit_sha=full_sha,
        path=path.strip("/"),
        content=content,
        encoding=enc,  # type: ignore[arg-type]
        content_type=content_type,
        language=_guess_language(path),
        size_bytes=len(raw),
        truncated=truncated,
        max_bytes=MAX_BLOB_BYTES,
    )


def download_skills(body: DownloadSkillsRequest) -> DownloadSkillsResponse:
    all_skills = list_skills()
    if body.all:
        targets = all_skills
    elif body.name:
        targets = [s for s in all_skills if s.slug == body.name or s.name == body.name]
    else:
        return DownloadSkillsResponse(
            downloaded=[],
            git_refs={},
            paths={},
            message="Specify all=true or name=<skill>.",
        )
    if not targets:
        return DownloadSkillsResponse(
            downloaded=[],
            git_refs={},
            paths={},
            message="No matching skills in repository.",
        )
    return DownloadSkillsResponse(
        downloaded=[s.slug for s in targets],
        git_refs={s.slug: s.git_ref for s in targets},
        paths={s.slug: s.path for s in targets},
        message="Resolved refs from local Git repository; materialize at pinned SHAs on client.",
    )


def sync_skills(body: SyncSkillsRequest) -> SyncSkillsResponse:
    repo = open_repo()
    branch = _default_branch(repo)
    full_sha, _ = resolve_ref(repo, branch)
    current = discover_skills(repo, branch)
    if body.names:
        synced = [s.slug for s in current if s.slug in body.names]
    else:
        synced = [s.slug for s in current]
    return SyncSkillsResponse(
        synced=synced,
        message=f"Local repo @ {branch}@{full_sha[:7]}; client should reset/check out updated refs.",
    )


def _submissions_path() -> Path:
    return git_dir() / ".zoo" / "submissions.json"


def load_submissions() -> list[GitSubmission]:
    path = _submissions_path()
    if not path.exists():
        return []
    data = json.loads(path.read_text(encoding="utf-8"))
    return [GitSubmission.model_validate(item) for item in data]


def save_submissions(items: list[GitSubmission]) -> None:
    path = _submissions_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = [s.model_dump(by_alias=True) for s in items]
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")


def list_submissions() -> list[GitSubmission]:
    open_repo()
    return load_submissions()


def get_submission(submission_id: str) -> Optional[GitSubmission]:
    return next((s for s in list_submissions() if s.id == submission_id), None)


def _branch_exists(repo: Repo, branch: str) -> bool:
    try:
        repo.commit(branch)
        return True
    except BadName:
        return False


def propose_submission(body: ProposeSubmissionRequest) -> ProposeSubmissionResponse:
    repo = open_repo()
    if not get_skill(body.skill_name):
        raise GitOperationError("Skill not found", "SKILL_NOT_FOUND")
    base = body.base_branch or _default_branch(repo)
    if not _branch_exists(repo, body.branch):
        raise GitOperationError(
            f"Branch not found in local repo: {body.branch}",
            "BRANCH_NOT_FOUND",
        )
    head_sha = repo.commit(body.branch).hexsha[:7]
    submission = GitSubmission(
        id=f"sub-{int(time.time() * 1000)}",
        kind="pr",
        skill_name=body.skill_name,
        branch=body.branch,
        base_branch=base,
        head_commit_sha=head_sha,
        status="open",
        title=body.title,
    )
    items = load_submissions()
    items.append(submission)
    save_submissions(items)
    return ProposeSubmissionResponse(
        submission=submission,
        message=(
            "Local submission recorded (no PR host): branch "
            f"{body.branch} → {base} @ {head_sha}. Maintainer merge via accept."
        ),
    )


def accept_submission(submission_id: str) -> ReviewActionResponse:
    repo = open_repo()
    submission = get_submission(submission_id)
    if not submission:
        raise KeyError("Submission not found")
    if submission.status != "open":
        raise GitOperationError("Submission is not open", "NOT_MERGEABLE")

    repo.git.checkout(submission.base_branch)
    try:
        repo.git.merge(submission.branch, "--no-edit")
    except GitCommandError as exc:
        repo.git.merge("--abort")
        raise GitOperationError(f"Merge failed: {exc}", "NOT_MERGEABLE") from exc

    submission.status = "merged"
    items = load_submissions()
    for i, s in enumerate(items):
        if s.id == submission_id:
            items[i] = submission
    save_submissions(items)
    return ReviewActionResponse(
        submission=submission,
        message=f"Merged branch {submission.branch} into {submission.base_branch} (local Git).",
    )


def fork_submission(submission_id: str) -> ReviewActionResponse:
    repo = open_repo()
    submission = get_submission(submission_id)
    if not submission:
        raise KeyError("Submission not found")

    fork_branch = f"fork/{submission_id}/{submission.skill_name}"
    head_full = repo.commit(submission.branch).hexsha
    try:
        repo.create_head(fork_branch, head_full)
    except GitCommandError as exc:
        raise GitOperationError(f"Fork branch failed: {exc}", "NOT_MERGEABLE") from exc

    submission.status = "forked"
    items = load_submissions()
    for i, s in enumerate(items):
        if s.id == submission_id:
            items[i] = submission
    save_submissions(items)
    return ReviewActionResponse(
        submission=submission,
        message=f"Created fork branch {fork_branch} at submission head (local Git, no new remote).",
    )


def init_project_context(body: ProjectContextInitRequest) -> ProjectContextInitResponse:
    repo = open_repo()
    if not get_skill(body.entry_skill_slug):
        raise GitOperationError("Entry skill not found", "SKILL_NOT_FOUND")
    branch = f"project/{body.project_name}/context"
    base = _default_branch(repo)
    if _branch_exists(repo, branch):
        message = f"Branch {branch} already exists."
    else:
        repo.create_head(branch, repo.commit(base))
        message = f"Created branch {branch} from {base} (seed entry skill on client)."
    return ProjectContextInitResponse(
        project_name=body.project_name,
        entry_skill_slug=body.entry_skill_slug,
        context_branch=branch,
        message=message,
    )
