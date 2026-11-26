"""LangGraph stateful agent orchestration pipeline for AETHER Intelligence."""

from __future__ import annotations

import time
from typing import Any, Dict, List, Optional, TypedDict

from langgraph.graph import END, START, StateGraph

from services.aether_core.voice.nlu import IntentPlan, parse_voice_intent


class AgentGraphState(TypedDict, total=False):
    prompt: str
    requested_agent: Optional[str]
    selected_agent: str
    intent_plan: Dict[str, Any]
    execution_plan: List[Dict[str, Any]]
    memory_snippets: List[str]
    permission_granted: bool
    requires_approval: bool
    execution_result: Dict[str, Any]
    verified: bool
    summary: str
    trace: List[Dict[str, Any]]


def _node_receive_request(state: AgentGraphState) -> AgentGraphState:
    trace = list(state.get("trace") or [])
    trace.append({"node": "receive_request", "ts": round(time.time(), 3)})
    return {"trace": trace}


def _node_identify_intent(state: AgentGraphState) -> AgentGraphState:
    plan: IntentPlan = parse_voice_intent(state.get("prompt", ""))
    trace = list(state.get("trace") or [])
    trace.append({"node": "identify_intent", "intent": plan.intent, "confidence": plan.confidence})
    return {
        "intent_plan": {
            "intent": plan.intent,
            "confidence": plan.confidence,
            "target_agent": plan.target_agent,
            "action": plan.action,
            "params": plan.params,
            "requires_confirmation": plan.requires_confirmation,
            "permission_scope": plan.permission_scope,
            "route_module": plan.route_module,
            "explanation": plan.explanation,
        },
        "trace": trace,
    }


def _node_build_plan(state: AgentGraphState) -> AgentGraphState:
    ip = state.get("intent_plan") or {}
    steps = [
        {"step": "intent_classification", "intent": ip.get("intent"), "confidence": ip.get("confidence")},
        {"step": "context_retrieval", "matches": len(state.get("memory_snippets") or [])},
        {"step": "permission_validation", "scope": ip.get("permission_scope"), "requires_confirmation": bool(ip.get("requires_confirmation"))},
    ]
    trace = list(state.get("trace") or [])
    trace.append({"node": "build_execution_plan", "steps": len(steps)})
    return {"execution_plan": steps, "trace": trace}


def _node_select_agent(state: AgentGraphState) -> AgentGraphState:
    req = state.get("requested_agent")
    ip = state.get("intent_plan") or {}
    selected = req or str(ip.get("target_agent") or "personal_assistant")
    trace = list(state.get("trace") or [])
    trace.append({"node": "select_agent", "agent": selected})
    return {"selected_agent": selected, "trace": trace}


def _node_validate_permissions(state: AgentGraphState) -> AgentGraphState:
    ip = state.get("intent_plan") or {}
    requires = bool(ip.get("requires_confirmation", False))
    trace = list(state.get("trace") or [])
    trace.append({"node": "validate_permissions", "requires_approval": requires})
    return {
        "requires_approval": requires,
        "permission_granted": not requires,
        "trace": trace,
    }


def _node_verify_and_summarize(state: AgentGraphState) -> AgentGraphState:
    ip = state.get("intent_plan") or {}
    requires = bool(state.get("requires_approval"))
    summary = (
        f"Approval checkpoint required before '{ip.get('action')}'"
        if requires
        else f"Validated plan for {state.get('selected_agent')} ({ip.get('intent')})"
    )
    trace = list(state.get("trace") or [])
    trace.append({"node": "verify_and_summarize", "verified": not requires})
    return {"verified": not requires, "summary": summary, "trace": trace}


def build_aether_langgraph():
    """Compile the stateful LangGraph agent planning & permission validation graph."""
    builder = StateGraph(AgentGraphState)
    builder.add_node("receive_request", _node_receive_request)
    builder.add_node("identify_intent", _node_identify_intent)
    builder.add_node("build_execution_plan", _node_build_plan)
    builder.add_node("select_agent", _node_select_agent)
    builder.add_node("validate_permissions", _node_validate_permissions)
    builder.add_node("verify_and_summarize", _node_verify_and_summarize)

    builder.add_edge(START, "receive_request")
    builder.add_edge("receive_request", "identify_intent")
    builder.add_edge("identify_intent", "build_execution_plan")
    builder.add_edge("build_execution_plan", "select_agent")
    builder.add_edge("select_agent", "validate_permissions")
    builder.add_edge("validate_permissions", "verify_and_summarize")
    builder.add_edge("verify_and_summarize", END)
    return builder.compile()


aether_agent_graph = build_aether_langgraph()


def run_agent_planning_graph(
    *,
    prompt: str,
    requested_agent: Optional[str] = None,
    memory_snippets: Optional[List[str]] = None,
) -> AgentGraphState:
    """Execute the compiled LangGraph workflow to classify, plan, select agent, and validate permissions."""
    initial: AgentGraphState = {
        "prompt": prompt,
        "requested_agent": requested_agent,
        "memory_snippets": memory_snippets or [],
        "trace": [],
    }
    return aether_agent_graph.invoke(initial)
