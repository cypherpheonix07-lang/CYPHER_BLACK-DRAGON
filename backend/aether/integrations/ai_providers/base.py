"""Canonical contracts and base types for AI provider validation, discovery, and testing."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class ProviderState(str, Enum):
    CONNECTED = "connected"
    CHECKING = "checking"
    DISCONNECTED = "disconnected"
    AUTHENTICATION_FAILED = "authentication_failed"
    RATE_LIMITED = "rate_limited"
    QUOTA_EXHAUSTED = "quota_exhausted"
    NOT_CONFIGURED = "not_configured"
    UNKNOWN = "unknown"


class ErrorCategory(str, Enum):
    NONE = "none"
    INVALID_FORMAT = "invalid_format"
    AUTHENTICATION_FAILED = "authentication_failed"
    PERMISSION_DENIED = "permission_denied"
    RATE_LIMITED = "rate_limited"
    QUOTA_EXHAUSTED = "quota_exhausted"
    UNSUPPORTED_MODEL = "unsupported_model"
    NETWORK_TIMEOUT = "network_timeout"
    UPSTREAM_ERROR = "upstream_error"
    MALFORMED_RESPONSE = "malformed_response"
    NOT_CONFIGURED = "not_configured"
    CANCELLED = "cancelled"


class ProviderModelInfo(BaseModel):
    provider_slug: str
    model_identifier: str
    display_name: str
    supports_chat: bool = True
    context_window: Optional[int] = None
    capabilities: List[str] = Field(default_factory=list)


class ValidationResult(BaseModel):
    valid: bool
    provider_slug: str
    provider_state: ProviderState
    error_category: ErrorCategory = ErrorCategory.NONE
    http_status: Optional[int] = None
    latency_ms: float = 0.0
    format_valid: bool = False
    masked_key: str = ""
    discovered_models_count: int = 0
    tested_model: Optional[str] = None
    response_preview: str = ""
    tokens_in: int = 0
    tokens_out: int = 0
    message: str = ""
    verified_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ProviderTestResult(BaseModel):
    test_id: str
    provider_slug: str
    model_identifier: str
    success: bool
    provider_state: ProviderState
    error_category: ErrorCategory = ErrorCategory.NONE
    http_status: Optional[int] = None
    latency_ms: float = 0.0
    tokens_in: int = 0
    tokens_out: int = 0
    response_text: str = ""
    error_message: Optional[str] = None
    tested_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ProviderHealthSnapshot(BaseModel):
    slug: str
    display_name: str
    state: ProviderState = ProviderState.UNKNOWN
    configured: bool = False
    key_source: str = "none"  # none | env | encrypted_db
    masked_key: Optional[str] = None
    last_verified_at: Optional[datetime] = None
    last_latency_ms: Optional[float] = None
    last_http_status: Optional[int] = None
    last_error_category: ErrorCategory = ErrorCategory.NONE
    last_message: str = "Not verified yet"
    discovered_models_count: int = 0
    extra: Dict[str, Any] = Field(default_factory=dict)
