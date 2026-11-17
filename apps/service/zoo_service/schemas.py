from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(
        populate_by_name=True,
        alias_generator=to_camel,
        ser_json_by_alias=True,
    )


class ApiErrorBody(CamelModel):
    error: str
    code: Optional[str] = None


class PingResponse(CamelModel):
    ok: Literal[True] = True
    service: Literal["zoo-v5"] = "zoo-v5"
    timestamp: str


class SkillSummary(CamelModel):
    name: str
    slug: str
    description: str
    git_ref: str = Field(alias="gitRef")
    path: str
    category: Optional[str] = None


class ListSkillsResponse(CamelModel):
    skills: list[SkillSummary]


class GetSkillResponse(CamelModel):
    skill: SkillSummary


class ProjectContextInitRequest(CamelModel):
    project_name: str
    entry_skill_slug: str


class ProjectContextInitResponse(CamelModel):
    project_name: str
    entry_skill_slug: str
    context_branch: str
    message: str


class DownloadSkillsRequest(CamelModel):
    all: Optional[bool] = None
    name: Optional[str] = None


class DownloadSkillsResponse(CamelModel):
    downloaded: list[str]
    git_refs: dict[str, str] = Field(alias="gitRefs")
    paths: dict[str, str] = Field(default_factory=dict)
    message: str


class SyncSkillsRequest(CamelModel):
    names: Optional[list[str]] = None


class SyncSkillsResponse(CamelModel):
    synced: list[str]
    message: str


class ProposeSubmissionRequest(CamelModel):
    skill_name: str
    branch: str
    base_branch: Optional[str] = None
    title: str
    description: Optional[str] = None


class GitSubmission(CamelModel):
    id: str
    kind: Literal["pr", "mr"]
    skill_name: str
    branch: str
    base_branch: str
    head_commit_sha: str
    status: Literal["open", "merged", "forked"]
    title: str


class ListSubmissionsResponse(CamelModel):
    submissions: list[GitSubmission]


class GetSubmissionResponse(CamelModel):
    submission: GitSubmission


class ProposeSubmissionResponse(CamelModel):
    submission: GitSubmission
    message: str


class ReviewActionResponse(CamelModel):
    submission: GitSubmission
    message: str


class SkillTreeEntry(CamelModel):
    name: str
    path: str
    type: Literal["file", "dir"]
    size_bytes: Optional[int] = None
    object_sha: Optional[str] = None


class SkillTreeResponse(CamelModel):
    slug: str
    git_ref: str
    resolved_commit_sha: str
    path: str
    entries: list[SkillTreeEntry]


class SkillBlobResponse(CamelModel):
    slug: str
    git_ref: str
    resolved_commit_sha: str
    path: str
    content: str
    encoding: Literal["utf-8", "base64"]
    content_type: str
    language: Optional[str] = None
    size_bytes: int
    truncated: bool
    max_bytes: int


class LoginRequest(CamelModel):
    username: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None


class AuthUser(CamelModel):
    id: str
    display_name: str
    roles: Optional[list[str]] = None


class LoginResponse(CamelModel):
    access_token: str
    token_type: Literal["Bearer"] = "Bearer"
    expires_in: Optional[int] = None
    user: Optional[AuthUser] = None


class AuthMeResponse(CamelModel):
    user: AuthUser


class LogoutResponse(CamelModel):
    ok: Literal[True] = True
