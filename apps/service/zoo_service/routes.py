from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request

from zoo_service import git_backend
from zoo_service.config import GitConfigError, GitOperationError
from zoo_service.schemas import (
    ApiErrorBody,
    AuthMeResponse,
    AuthUser,
    DownloadSkillsRequest,
    DownloadSkillsResponse,
    GetSkillResponse,
    GetSubmissionResponse,
    ListSkillsResponse,
    ListSubmissionsResponse,
    LoginRequest,
    LoginResponse,
    LogoutResponse,
    PingResponse,
    ProjectContextInitRequest,
    ProjectContextInitResponse,
    ProposeSubmissionRequest,
    ProposeSubmissionResponse,
    ReviewActionResponse,
    SkillBlobResponse,
    SkillTreeResponse,
    SyncSkillsRequest,
    SyncSkillsResponse,
)

router = APIRouter()

DEV_TOKEN = "dev-token"
DEV_USER = AuthUser(
    id="u-dev", display_name="Developer", roles=["developer", "maintainer"]
)


def error(status: int, message: str, code: str) -> HTTPException:
    return HTTPException(
        status_code=status,
        detail=ApiErrorBody(error=message, code=code).model_dump(by_alias=True),
    )


def _map_git_errors(exc: Exception) -> HTTPException:
    if isinstance(exc, GitConfigError):
        return error(503, str(exc), exc.code)
    if isinstance(exc, GitOperationError):
        status = 404 if exc.code in ("SKILL_NOT_FOUND", "BRANCH_NOT_FOUND") else 409
        if exc.code == "GIT_REMOTE_UNAVAILABLE":
            status = 503
        if exc.code == "INVALID_REQUEST":
            status = 400
        return error(status, str(exc), exc.code)
    if isinstance(exc, LookupError):
        if str(exc) == "skill":
            return error(404, "Skill not found", "SKILL_NOT_FOUND")
        return error(404, "Path not found", "PATH_NOT_FOUND")
    raise exc


@router.get("/ping", response_model=PingResponse)
@router.get("/health", response_model=PingResponse)
def ping() -> PingResponse:
    return PingResponse(
        timestamp=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    )


@router.get("/skills", response_model=ListSkillsResponse)
def skills_list() -> ListSkillsResponse:
    try:
        return ListSkillsResponse(skills=git_backend.list_skills())
    except (GitConfigError, GitOperationError) as exc:
        raise _map_git_errors(exc) from exc


@router.get("/skills/{slug}", response_model=GetSkillResponse)
def skill_get(slug: str) -> GetSkillResponse:
    try:
        skill = git_backend.get_skill(slug)
    except (GitConfigError, GitOperationError) as exc:
        raise _map_git_errors(exc) from exc
    if not skill:
        raise error(404, "Skill not found", "SKILL_NOT_FOUND")
    return GetSkillResponse(skill=skill)


@router.get("/skills/{slug}/tree", response_model=SkillTreeResponse)
def skill_tree(
    slug: str,
    git_ref: str = Query(alias="gitRef"),
    path: str = "",
    recursive: bool = False,
) -> SkillTreeResponse:
    if not git_ref:
        raise error(400, "gitRef is required", "INVALID_REQUEST")
    try:
        return git_backend.skill_tree(slug, git_ref, path, recursive=recursive)
    except (GitConfigError, GitOperationError, LookupError) as exc:
        raise _map_git_errors(exc) from exc


@router.get("/skills/{slug}/blob", response_model=SkillBlobResponse)
def skill_blob(
    slug: str,
    git_ref: str = Query(alias="gitRef"),
    path: str = Query(...),
    encoding: str = "utf-8",
) -> SkillBlobResponse:
    if not git_ref or not path:
        raise error(400, "gitRef and path are required", "INVALID_REQUEST")
    try:
        return git_backend.skill_blob(slug, git_ref, path, encoding=encoding)
    except (GitConfigError, GitOperationError, LookupError) as exc:
        raise _map_git_errors(exc) from exc


@router.post("/skills/download", response_model=DownloadSkillsResponse)
def skills_download(body: DownloadSkillsRequest) -> DownloadSkillsResponse:
    try:
        return git_backend.download_skills(body)
    except (GitConfigError, GitOperationError) as exc:
        raise _map_git_errors(exc) from exc


@router.post("/skills/sync", response_model=SyncSkillsResponse)
def skills_sync(body: SyncSkillsRequest) -> SyncSkillsResponse:
    try:
        return git_backend.sync_skills(body)
    except (GitConfigError, GitOperationError) as exc:
        raise _map_git_errors(exc) from exc


@router.post("/projects/context-init", response_model=ProjectContextInitResponse)
def project_context_init(body: ProjectContextInitRequest) -> ProjectContextInitResponse:
    try:
        return git_backend.init_project_context(body)
    except GitOperationError as exc:
        raise _map_git_errors(exc) from exc
    except GitConfigError as exc:
        raise _map_git_errors(exc) from exc


@router.post("/submissions/propose", response_model=ProposeSubmissionResponse)
def submissions_propose(body: ProposeSubmissionRequest) -> ProposeSubmissionResponse:
    try:
        if not git_backend.get_skill(body.skill_name):
            raise error(404, "Skill not found", "SKILL_NOT_FOUND")
        return git_backend.propose_submission(body)
    except GitOperationError as exc:
        raise _map_git_errors(exc) from exc
    except GitConfigError as exc:
        raise _map_git_errors(exc) from exc


@router.get("/submissions", response_model=ListSubmissionsResponse)
def submissions_list() -> ListSubmissionsResponse:
    try:
        return ListSubmissionsResponse(submissions=git_backend.list_submissions())
    except GitConfigError as exc:
        raise _map_git_errors(exc) from exc


@router.get("/submissions/{submission_id}", response_model=GetSubmissionResponse)
def submission_get(submission_id: str) -> GetSubmissionResponse:
    submission = git_backend.get_submission(submission_id)
    if not submission:
        raise error(404, "Submission not found", "SUBMISSION_NOT_FOUND")
    return GetSubmissionResponse(submission=submission)


@router.post("/submissions/{submission_id}/accept", response_model=ReviewActionResponse)
def submission_accept(submission_id: str) -> ReviewActionResponse:
    try:
        return git_backend.accept_submission(submission_id)
    except KeyError as exc:
        raise error(404, "Submission not found", "SUBMISSION_NOT_FOUND") from exc
    except (GitOperationError, GitConfigError) as exc:
        raise _map_git_errors(exc) from exc


@router.post("/submissions/{submission_id}/fork", response_model=ReviewActionResponse)
def submission_fork(submission_id: str) -> ReviewActionResponse:
    try:
        return git_backend.fork_submission(submission_id)
    except KeyError as exc:
        raise error(404, "Submission not found", "SUBMISSION_NOT_FOUND") from exc
    except (GitOperationError, GitConfigError) as exc:
        raise _map_git_errors(exc) from exc


@router.post("/auth/login", response_model=LoginResponse)
def auth_login(body: LoginRequest) -> LoginResponse:
    if body.username == "dev" and body.password == "dev":
        return LoginResponse(
            access_token=DEV_TOKEN,
            expires_in=3600,
            user=DEV_USER,
        )
    raise error(401, "Invalid credentials", "AUTH_REQUIRED")


def _user_from_request(request: Request) -> Optional[AuthUser]:
    auth = request.headers.get("authorization", "")
    if (
        auth.lower().startswith("bearer ")
        and auth.split(" ", 1)[1].strip() == DEV_TOKEN
    ):
        return DEV_USER
    return None


@router.get("/auth/me", response_model=AuthMeResponse)
def auth_me(request: Request) -> AuthMeResponse:
    user = _user_from_request(request)
    if not user:
        raise error(401, "Unauthorized", "AUTH_REQUIRED")
    return AuthMeResponse(user=user)


@router.post("/auth/logout", response_model=LogoutResponse)
def auth_logout() -> LogoutResponse:
    return LogoutResponse()


@router.get("/auth/oauth/{provider}/authorize")
def oauth_authorize(provider: str):
    raise error(
        501,
        f"OAuth provider '{provider}' not configured (stub)",
        "NOT_IMPLEMENTED",
    )


@router.get("/auth/oauth/{provider}/callback")
def oauth_callback(provider: str):
    raise error(
        501,
        f"OAuth callback for '{provider}' not configured (stub)",
        "NOT_IMPLEMENTED",
    )
