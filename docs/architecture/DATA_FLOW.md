# AETHER Data & Control Flows

## 1. Request Correlation & Security Pipeline
`Client Request -> Correlation-ID Middleware -> CORS & Origin Check -> Rate Limiter -> JWT + DB Session Lookup -> Sentinel Lock Check (423 if locked) -> Pydantic Schema Validation -> Service Layer -> AuditLog / SecurityEvent -> JSON Response`

## 2. Voice Command Execution Pipeline
`Audio Capture -> VoiceActivityDetector -> SpeechToTextEngine (faster-whisper / Web Speech) -> IntentRecognitionEngine {intent, entities, requires_confirmation} -> Permission Check -> User Confirmation (if sensitive) -> Target Agent / Device Gateway -> Result Verification -> TextToSpeechEngine`

## 3. Sentinel 8-Second Continuous Monitoring Pipeline
`CameraManager Frame -> Face Detection & Quality Validation -> Encrypted Template Cosine Similarity -> Temporal Debounce Quorum (>=2 frames) -> 8s Grace Countdown (GRACE_PERIOD) -> Persist Session.is_locked=True -> Broadcast /ws/security -> Require Reauthentication`

## 4. LangGraph Stateful Agent Execution
`receive_request -> identify_intent -> build_execution_plan -> select_agent -> retrieve_memory -> validate_permissions -> execute_or_gate -> verify_results -> summarize_and_save`
