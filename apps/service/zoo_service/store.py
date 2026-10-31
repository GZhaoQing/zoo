from __future__ import annotations

from datetime import datetime, timezone

from zoo_service import git_backend
from zoo_service.schemas import PingResponse

MAX_BLOB_BYTES = git_backend.MAX_BLOB_BYTES

get_ping = lambda: PingResponse(
    timestamp=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
)

list_skills = git_backend.list_skills
get_skill = git_backend.get_skill
skill_tree = git_backend.skill_tree
skill_blob = git_backend.skill_blob
download_skills = git_backend.download_skills
sync_skills = git_backend.sync_skills
propose_submission = git_backend.propose_submission
list_submissions = git_backend.list_submissions
get_submission = git_backend.get_submission
accept_submission = git_backend.accept_submission
fork_submission = git_backend.fork_submission
init_project_context = git_backend.init_project_context
