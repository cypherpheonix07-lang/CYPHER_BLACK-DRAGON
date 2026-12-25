"""AETHER Voice & Gesture Intelligence router (NLU, TTS, MediaPipe/NumPy Gesture Studio)."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.ai.orchestrator import run_orchestrated_chat
from services.aether_core.config import Settings, get_settings
from services.aether_core.crypto import FieldCipher
from services.aether_core.db.base import get_db_session
from services.aether_core.db.models import (
    GestureProfile,
    GestureSample,
    VoicePreference,
)
from services.aether_core.devices.gateway import execute_device_command
from services.aether_core.security.audit import record_audit_log
from services.aether_core.security.dependencies import AuthContext, require_unlocked_session
from services.aether_core.vision.gesture_engine import extract_landmark_features, gesture_engine
from services.aether_core.voice.elevenlabs import (
    ElevenLabsError,
    clone_elevenlabs_voice,
    list_elevenlabs_voices,
    synthesize_elevenlabs_speech,
)
from services.aether_core.voice.nlu import parse_voice_intent
from services.aether_core.voice.tts_stt import probe_audio_capabilities, speak_local

router = APIRouter(prefix="/api/v1", tags=["voice-motion"])


class VoiceInterpretRequest(BaseModel):
    transcript: str
    execute: bool = True
    confirmed: bool = False
    conversation_id: Optional[str] = None


class VoiceSpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


class ElevenLabsTtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2500)
    voice_id: Optional[str] = Field(default=None, max_length=128)
    model_id: Optional[str] = Field(default=None, max_length=128)
    stability: float = Field(default=0.5, ge=0.0, le=1.0)
    similarity_boost: float = Field(default=0.75, ge=0.0, le=1.0)


class VoicePrefUpdate(BaseModel):
    mode: Optional[str] = None
    language: Optional[str] = None
    tts_enabled: Optional[bool] = None
    tts_voice: Optional[str] = None
    speech_rate: Optional[float] = Field(default=None, ge=0.5, le=2.0)
    wake_word: Optional[str] = None
    require_confirm_sensitive: Optional[bool] = None


class GestureProfileCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    label: str = Field(min_length=2, max_length=64)
    action: str = Field(min_length=2, max_length=80)
    requires_confirmation: bool = False
    sensitivity: float = Field(default=0.72, ge=0.4, le=0.98)


class GestureSampleAdd(BaseModel):
    profile_id: str
    landmarks: List[List[float]] = Field(min_length=21, max_length=21)


class GestureClassifyRequest(BaseModel):
    landmarks: List[List[float]] = Field(min_length=21, max_length=21)
    debounce_seconds: float = 1.1
    min_confidence: float = 0.65


class GestureImportRequest(BaseModel):
    profiles: List[Dict[str, Any]]


@router.get("/voice/capabilities")
async def voice_capabilities() -> Dict[str, Any]:
    return probe_audio_capabilities()


@router.get("/voice/preferences")
async def get_voice_preferences(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    pref = (await db.execute(select(VoicePreference).where(VoicePreference.user_id == ctx.user.id))).scalar_one_or_none()
    if pref is None:
        pref = VoicePreference(user_id=ctx.user.id)
        db.add(pref)
        await db.commit()
    return {
        "mode": pref.mode,
        "language": pref.language,
        "tts_enabled": pref.tts_enabled,
        "tts_voice": pref.tts_voice,
        "speech_rate": pref.speech_rate,
        "wake_word": pref.wake_word,
        "require_confirm_sensitive": pref.require_confirm_sensitive,
    }


@router.put("/voice/preferences")
async def update_voice_preferences(
    body: VoicePrefUpdate,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    pref = (await db.execute(select(VoicePreference).where(VoicePreference.user_id == ctx.user.id))).scalar_one_or_none()
    if pref is None:
        pref = VoicePreference(user_id=ctx.user.id)
        db.add(pref)
    for field_name in ("mode", "language", "tts_enabled", "tts_voice", "speech_rate", "wake_word", "require_confirm_sensitive"):
        val = getattr(body, field_name)
        if val is not None:
            setattr(pref, field_name, val)
    await db.commit()
    return {"updated": True}


@router.post("/voice/speak")
async def voice_speak(
    body: VoiceSpeakRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    pref = (await db.execute(select(VoicePreference).where(VoicePreference.user_id == ctx.user.id))).scalar_one_or_none()
    rate = pref.speech_rate if pref else 1.05
    spoken_host = await speak_local(body.text, rate)
    return {"spoken_on_host": spoken_host, "provider": "local_pyttsx3", "text": body.text}


@router.get("/voice/elevenlabs/voices")
async def elevenlabs_voices(
    ctx: AuthContext = Depends(require_unlocked_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    _ = ctx
    return await list_elevenlabs_voices(settings)


@router.post("/voice/elevenlabs/tts")
async def elevenlabs_tts(
    body: ElevenLabsTtsRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    settings: Settings = Depends(get_settings),
) -> Response:
    _ = ctx
    try:
        audio_bytes, media_type = await synthesize_elevenlabs_speech(
            text=body.text,
            settings=settings,
            voice_id=body.voice_id,
            model_id=body.model_id,
            stability=body.stability,
            similarity_boost=body.similarity_boost,
        )
    except ElevenLabsError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    return Response(content=audio_bytes, media_type=media_type)


@router.post("/voice/elevenlabs/clone")
async def elevenlabs_clone(
    name: str = Form(..., min_length=2, max_length=80),
    description: str = Form(default="", max_length=400),
    files: List[UploadFile] = File(...),
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    max_file_bytes = 12 * 1024 * 1024
    prepared: List[tuple[str, bytes, str]] = []
    for upload in files[:5]:
        data = await upload.read(max_file_bytes + 1)
        if len(data) > max_file_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Audio sample '{upload.filename}' exceeds 12 MB limit.",
            )
        if data:
            prepared.append(
                (upload.filename or "sample.mp3", data, upload.content_type or "audio/mpeg")
            )
    try:
        result = await clone_elevenlabs_voice(
            name=name,
            files=prepared,
            settings=settings,
            description=description,
        )
    except ElevenLabsError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    await record_audit_log(
        db,
        actor=ctx.user.username,
        action="elevenlabs_voice_cloned",
        resource=f"voice:{result.get('voice_id', '')}",
        outcome="success",
        user_id=ctx.user.id,
        details={"name": name},
    )
    await db.commit()
    return result


@router.post("/voice/interpret")
async def interpret_voice_command(
    body: VoiceInterpretRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Parse voice transcript through NLU -> permission validation -> execution."""
    plan = parse_voice_intent(body.transcript)
    result: Dict[str, Any] = {
        "transcript": body.transcript,
        "intent": plan.intent,
        "confidence": plan.confidence,
        "target_agent": plan.target_agent,
        "action": plan.action,
        "params": plan.params,
        "route_module": plan.route_module,
        "requires_confirmation": plan.requires_confirmation,
        "permission_scope": plan.permission_scope,
        "explanation": plan.explanation,
        "executed": False,
        "response_text": plan.explanation,
    }

    if not body.execute or plan.intent == "empty":
        return result

    if plan.requires_confirmation and not body.confirmed:
        result["awaiting_confirmation"] = True
        result["response_text"] = f"Confirmation required: {plan.explanation}"
        return result

    if plan.intent == "sentinel_lock":
        ctx.session.is_locked = True
        ctx.session.lock_reason = "Locked via voice command"
        ctx.session.sentinel_state = "LOCKED"
        await db.commit()
        result["executed"] = True
        result["response_text"] = "AETHER session locked."
        return result

    if plan.intent in ("device_power", "device_thermostat", "device_night_mode"):
        from services.aether_core.db.models import Device

        devs = (await db.execute(select(Device))).scalars().all()
        matched_cmds = []
        for d in devs:
            if plan.intent == "device_thermostat" and d.category == "thermostat":
                rec = await execute_device_command(
                    db, device=d, user_id=ctx.user.id, command="set_temperature", params=plan.params, confirmed=True, settings=settings
                )
                matched_cmds.append(f"{d.name}: {rec.result_message}")
            elif plan.intent == "device_night_mode" and d.category == "switch":
                rec = await execute_device_command(
                    db, device=d, user_id=ctx.user.id, command="activate_night_mode", params={"enabled": True}, confirmed=True, settings=settings
                )
                matched_cmds.append(f"{d.name}: {rec.result_message}")
            elif plan.intent == "device_power":
                room_target = plan.params.get("room", "all")
                cat_target = plan.params.get("category", "light")
                if d.category == cat_target and (room_target == "all" or room_target in d.room.lower() or room_target in d.name.lower()):
                    cmd_name = "turn_on" if plan.params.get("power") == "on" else "turn_off"
                    rec = await execute_device_command(
                        db, device=d, user_id=ctx.user.id, command=cmd_name, params={}, confirmed=True, settings=settings
                    )
                    matched_cmds.append(f"{d.name}: {rec.result_message}")
        result["executed"] = len(matched_cmds) > 0
        result["response_text"] = "; ".join(matched_cmds) if matched_cmds else "No matching authorized devices found."
        return result

    # For briefing / conversation / agent dispatch, run orchestrated AI pipeline
    cipher = FieldCipher(settings.master_key_b64)
    ai_res = await run_orchestrated_chat(
        db,
        user_id=ctx.user.id,
        prompt=body.transcript,
        conversation_id=body.conversation_id,
        agent_slug=plan.target_agent,
        model_identifier=None,
        settings=settings,
        cipher=cipher,
        sentinel_state=ctx.session.sentinel_state,
    )
    result["executed"] = True
    result["ai_result"] = ai_res
    result["response_text"] = ai_res["content"]
    await record_audit_log(db, actor=ctx.user.email, action="voice_command_executed", resource=plan.intent, user_id=ctx.user.id)
    await db.commit()
    return result


# --- Gesture Studio Endpoints ---

@router.get("/gestures/profiles")
async def list_gesture_profiles(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    profiles = (await db.execute(select(GestureProfile).order_by(GestureProfile.is_default.desc(), GestureProfile.name))).scalars().all()
    samples = (await db.execute(select(GestureSample))).scalars().all()
    counts: Dict[str, int] = {}
    for s in samples:
        counts[s.profile_id] = counts.get(s.profile_id, 0) + 1
    return {
        "profiles": [
            {
                "id": p.id,
                "name": p.name,
                "label": p.label,
                "action": p.action,
                "is_default": p.is_default,
                "is_enabled": p.is_enabled,
                "requires_confirmation": p.requires_confirmation,
                "sensitivity": p.sensitivity,
                "model_version": p.model_version,
                "accuracy_score": p.accuracy_score,
                "sample_count": counts.get(p.id, 0),
            }
            for p in profiles
        ],
        "model_metrics": gesture_engine.custom_model.metrics,
        "model_version": gesture_engine.custom_model.version,
    }


@router.post("/gestures/profiles")
async def create_gesture_profile(
    body: GestureProfileCreate,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    prof = GestureProfile(
        name=body.name.strip(),
        label=body.label.strip().lower().replace(" ", "_"),
        action=body.action.strip(),
        is_default=False,
        requires_confirmation=body.requires_confirmation,
        sensitivity=body.sensitivity,
    )
    db.add(prof)
    await db.commit()
    return {"id": prof.id, "name": prof.name, "label": prof.label, "action": prof.action}


@router.delete("/gestures/profiles/{profile_id}")
async def delete_gesture_profile(
    profile_id: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    prof = await db.get(GestureProfile, profile_id)
    if prof is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gesture profile not found")
    await db.delete(prof)
    await db.commit()
    return {"deleted": True}


@router.post("/gestures/samples")
async def record_gesture_sample(
    body: GestureSampleAdd,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    prof = await db.get(GestureProfile, body.profile_id)
    if prof is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gesture profile not found")
    features = extract_landmark_features(body.landmarks)
    sample = GestureSample(
        profile_id=prof.id,
        label=prof.label,
        landmarks_json=body.landmarks,
        features_json=features,
    )
    db.add(sample)
    await db.commit()
    return {"recorded": True, "sample_id": sample.id, "label": prof.label, "feature_dim": len(features)}


@router.post("/gestures/train")
async def train_custom_gesture_model(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    samples = (await db.execute(select(GestureSample))).scalars().all()
    if len(samples) < 4:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Record at least 4 labeled hand landmark samples across 2+ gestures before training.",
        )
    features = [s.features_json for s in samples]
    labels = [s.label for s in samples]
    try:
        report = gesture_engine.custom_model.train(features, labels)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    profiles = (await db.execute(select(GestureProfile))).scalars().all()
    for p in profiles:
        if p.label in report.get("per_class", {}):
            p.model_version = report["version"]
            p.accuracy_score = report["accuracy"]
    await record_audit_log(
        db, actor=ctx.user.email, action="gesture_model_trained", resource=f"v{report['version']}", user_id=ctx.user.id, details=report
    )
    await db.commit()
    return report


@router.post("/gestures/classify")
async def classify_gesture_frame(
    body: GestureClassifyRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    res = gesture_engine.classify(
        session_id=ctx.session.id,
        landmarks=body.landmarks,
        debounce_seconds=body.debounce_seconds,
        min_confidence=body.min_confidence,
    )
    prof = (await db.execute(select(GestureProfile).where(GestureProfile.label == res["gesture"]))).scalar_one_or_none()
    res["mapped_action"] = prof.action if prof and prof.is_enabled else None
    res["requires_confirmation"] = bool(prof.requires_confirmation) if prof else False
    return res


@router.get("/gestures/export")
async def export_gesture_config(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    profiles = (await db.execute(select(GestureProfile))).scalars().all()
    return {
        "version": 1,
        "profiles": [
            {
                "name": p.name,
                "label": p.label,
                "action": p.action,
                "requires_confirmation": p.requires_confirmation,
                "sensitivity": p.sensitivity,
            }
            for p in profiles
        ],
    }


@router.post("/gestures/import")
async def import_gesture_config(
    body: GestureImportRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    imported = 0
    for item in body.profiles:
        lbl = str(item.get("label", "")).strip()
        if not lbl:
            continue
        existing = (await db.execute(select(GestureProfile).where(GestureProfile.label == lbl))).scalar_one_or_none()
        if existing:
            existing.action = str(item.get("action", existing.action))
            existing.requires_confirmation = bool(item.get("requires_confirmation", existing.requires_confirmation))
            existing.sensitivity = float(item.get("sensitivity", existing.sensitivity))
        else:
            db.add(
                GestureProfile(
                    name=str(item.get("name", lbl.title())),
                    label=lbl,
                    action=str(item.get("action", "noop")),
                    requires_confirmation=bool(item.get("requires_confirmation", False)),
                    sensitivity=float(item.get("sensitivity", 0.72)),
                )
            )
        imported += 1
    await db.commit()
    return {"imported": imported}
