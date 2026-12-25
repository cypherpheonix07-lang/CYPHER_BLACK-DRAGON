# AETHER Integration Register

| Integration | Adapter Module | Mode / Status | Credential / Hardware Dependency | Honesty Policy |
|---|---|---|---|---|
| Local Windows Telemetry | `services/aether_core/companion/telemetry.py` | Live (`psutil` + Win32) | Local Windows host | 100% real local hardware stats |
| Local Windows Companion | `services/aether_core/companion/server.py` | Live (Paired Loopback) | Pairing token + opt-in policy | Restricted tool registry only |
| OpenAI (`gpt-5.2`) | `services/aether_core/ai/providers.py` | Ready (Key-Gated) | `OPENAI_API_KEY` | Marked unconfigured without key |
| Google Gemini (`gemini-3-flash-preview`) | `services/aether_core/ai/providers.py` | Ready (Key-Gated) | `GEMINI_API_KEY` | Marked unconfigured without key |
| Anthropic Claude (`claude-sonnet-4-5`) | `services/aether_core/ai/providers.py` | Ready (Key-Gated) | `ANTHROPIC_API_KEY` | Marked unconfigured without key |
| Local Ollama | `services/aether_core/ai/providers.py` | Ready (Runtime-Gated) | Local Ollama at `:11434` | Probed live; never faked |
| Local Offline AI Engine | `services/aether_core/ai/providers.py` | Always Available (`LOCAL_OFFLINE`) | None | Explicitly labeled deterministic/local |
| Gmail & Google Calendar | `services/aether_core/integrations/google_oauth.py` | OAuth2 Ready (Cred-Gated) | `GOOGLE_CLIENT_ID` & `SECRET` | Wizard shown until OAuth succeeds |
| Home Assistant | `services/aether_core/devices/home_assistant.py` | REST Adapter Ready | `HOME_ASSISTANT_URL` & `TOKEN` | Never marked connected until API test passes |
| MQTT Broker | `services/aether_core/devices/mqtt_gateway.py` | `paho-mqtt` Ready | `MQTT_BROKER_HOST` | Verified connect/publish ack |
| Virtual Smart Home Sandbox | `services/aether_core/devices/sandbox.py` | Explicitly `SIMULATED` | None | Clearly badged `SIMULATED` in UI & API |
| Webcam Face & Gesture CV | `services/aether_core/vision/` | Live (`OpenCV`/`MediaPipe`/`sklearn`) | Webcam + browser/host permission | Graceful fallback & sensor-status alert |
| Voice Recognition & TTS | `services/aether_core/voice/` | Hybrid (Web Speech + `pyttsx3`/NLU) | Microphone + browser/OS audio | Capability-checked; no false background promise |
| GitHub / Notion / GitLab / Slack / Drive | `services/aether_core/integrations/connectors.py` | Extensible Connector Registry | Service OAuth/API token | Explicit setup & connection test required |
