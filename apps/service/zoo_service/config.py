from __future__ import annotations

import os
from pathlib import Path

SKILLS_PREFIX = os.environ.get("ZOO_SKILLS_PREFIX", "skills")
DEFAULT_BRANCH = os.environ.get("ZOO_DEFAULT_BRANCH", "main")
SUBMISSIONS_REL = ".zoo/submissions.json"


def git_dir() -> Path:
    raw = os.environ.get("ZOO_SKILLS_GIT_DIR", "").strip()
    if not raw:
        raise GitConfigError(
            "ZOO_SKILLS_GIT_DIR is not set (absolute path to local skills Git repo)",
            "GIT_REMOTE_UNAVAILABLE",
        )
    path = Path(raw).resolve()
    if not path.exists():
        raise GitConfigError(
            f"ZOO_SKILLS_GIT_DIR does not exist: {path}",
            "GIT_REMOTE_UNAVAILABLE",
        )
    if not (path / ".git").exists() and not _is_bare_git(path):
        raise GitConfigError(
            f"ZOO_SKILLS_GIT_DIR is not a Git repository: {path}",
            "GIT_REMOTE_UNAVAILABLE",
        )
    return path


def _is_bare_git(path: Path) -> bool:
    return path.is_dir() and (path / "HEAD").exists() and (path / "objects").exists()


class GitConfigError(Exception):
    def __init__(self, message: str, code: str = "GIT_REMOTE_UNAVAILABLE"):
        super().__init__(message)
        self.code = code


class GitOperationError(Exception):
    def __init__(self, message: str, code: str):
        super().__init__(message)
        self.code = code
