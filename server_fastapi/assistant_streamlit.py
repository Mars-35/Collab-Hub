"""CollabHub AI Assistant — exact same UI & BYOK architecture built with Streamlit + LangChain.

Run standalone:
  cd server_fastapi && .venv311/bin/streamlit run assistant_streamlit.py --server.port 8501
"""
import html
import ipaddress
from urllib.parse import urlparse

import streamlit as st
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

from app.prompts import COLLABHUB_SYSTEM_PROMPT

st.set_page_config(
    page_title="AI Assistant",
    page_icon="✨",
    layout="centered",
    initial_sidebar_state="collapsed",
)

# Exact same obsidian-gold drawer look as CollabHub's native AI Assistant
st.markdown(
    """
    <style>
      #MainMenu, header, footer, [data-testid="stToolbar"], [data-testid="stDecoration"],
      [data-testid="stSidebar"], [data-testid="stSidebarCollapsedControl"] {
        display: none !important;
      }
      .stApp {
        background: transparent !important;
        color: #f8fafc !important;
      }
      .block-container {
        max-width: 520px !important;
        margin: 12px auto 0 auto !important;
        padding: 16px 16px 86px 16px !important;
        background: rgba(11, 16, 30, 0.94);
        border: 1px solid rgba(245, 185, 66, 0.36);
        border-radius: 20px;
        box-shadow: 0 28px 70px rgba(0, 0, 0, 0.65);
      }
      .assistant-head {
        padding-bottom: 10px;
        margin-bottom: 10px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .assistant-title {
        font-size: 16px;
        font-weight: 700;
        color: #f8fafc;
        margin: 0;
      }
      .assistant-sub {
        font-size: 11px;
        color: #8b9bb4;
        font-family: ui-monospace, SFMono-Regular, monospace;
        margin: 2px 0 0 0;
      }
      div[data-testid="stExpander"] {
        background: rgba(5, 8, 17, 0.72);
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 13px;
        margin-bottom: 10px;
      }
      div[data-testid="stExpander"] summary {
        font-size: 12.5px;
        font-weight: 600;
        color: #fde68a;
        padding: 7px 10px;
      }
      div[data-testid="stChatMessage"] {
        background: rgba(30, 41, 59, 0.55);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 12px;
        padding: 10px 12px;
        margin-bottom: 8px;
        font-size: 13.5px;
      }
      div[data-testid="stChatMessage"]:has([aria-label="Chat message from user"]),
      div[data-testid="stChatMessage"]:has([data-testid="stChatMessageAvatarUser"]) {
        margin-left: 34px;
        background: linear-gradient(135deg, rgba(245, 185, 66, 0.22), rgba(217, 119, 6, 0.14));
        border-color: rgba(245, 185, 66, 0.34);
      }
      div[data-testid="stChatMessage"] [data-testid="stChatMessageAvatarCustom"] {
        background: rgba(245, 185, 66, 0.14);
        border: 1px solid rgba(245, 185, 66, 0.35);
        border-radius: 10px;
        color: #fde68a;
      }
      .chat-meta {
        display: block;
        margin-top: 6px;
        font-family: ui-monospace, SFMono-Regular, monospace;
        font-size: 10px;
        color: #8b9bb4;
      }
      div[data-testid="stBottomBlockContainer"] {
        max-width: 460px !important;
        margin: 0 auto !important;
        background: rgba(11, 16, 30, 0.96) !important;
        padding: 8px 14px 12px 14px !important;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
      }
      label {
        font-size: 11px !important;
        color: #8b9bb4 !important;
      }
      button[kind="primary"] {
        background: linear-gradient(135deg, #fde047 0%, #f5b942 48%, #ea580c 100%) !important;
        color: #0b0f19 !important;
        border: none !important;
        font-weight: 700 !important;
      }
    </style>
    """,
    unsafe_allow_html=True,
)

PROVIDER_PRESETS = {
    "Groq": ("https://api.groq.com/openai/v1", "openai/gpt-oss-20b"),
    "OpenAI": ("https://api.openai.com/v1", "gpt-4o-mini"),
    "Google Gemini": ("https://generativelanguage.googleapis.com/v1beta/openai/", "gemini-2.5-flash"),
    "OpenRouter": ("https://openrouter.ai/api/v1", "anthropic/claude-3.5-sonnet"),
    "Ollama (Local)": ("http://localhost:11434/v1", "llama3.2"),
    "Custom URL": ("", ""),
}

SYSTEM_PROMPT = COLLABHUB_SYSTEM_PROMPT


def validate_base_url(url: str) -> tuple[bool, str]:
    """Same SSRF protection as FastAPI chat_router.py."""
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False, "Base URL must start with http:// or https://"
    host = parsed.hostname.lower()
    if host in ("169.254.169.254", "metadata.google.internal"):
        return False, "Disallowed base URL host."
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_link_local:
            return False, "Disallowed link-local base URL host."
    except ValueError:
        pass
    return True, cleaned


# ---- Session State ----
if "messages" not in st.session_state:
    st.session_state.messages = []
if "cfg" not in st.session_state:
    st.session_state.cfg = {
        "provider": "Groq",
        "model": "openai/gpt-oss-20b",
        "base_url": PROVIDER_PRESETS["Groq"][0],
        "api_key": "",
        "temperature": 0.5,
        "ready": False,
    }
if "provider_select" not in st.session_state:
    st.session_state.provider_select = st.session_state.cfg["provider"]
    st.session_state.model_input = st.session_state.cfg["model"]
    st.session_state.url_input = st.session_state.cfg["base_url"]


def _on_provider_change():
    url, mdl = PROVIDER_PRESETS[st.session_state.provider_select]
    if url:
        st.session_state.url_input = url
    if mdl:
        st.session_state.model_input = mdl


cfg = st.session_state.cfg

# ---- Header (identical structure to vanilla JS drawer) ----
sub_text = (
    f"{cfg['provider'].lower()} · {cfg['model']} · temp {float(cfg.get('temperature', 0.5)):.1f}"
    if cfg["ready"]
    else "Configure API key to start"
)
h_left, h_clear = st.columns([4, 1])
with h_left:
    st.markdown(
        f'<div class="assistant-head">'
        f'<p class="assistant-title">AI Assistant</p>'
        f'<p class="assistant-sub">{html.escape(sub_text)}</p>'
        f"</div>",
        unsafe_allow_html=True,
    )
with h_clear:
    if st.button("Clear", use_container_width=True, help="Clear conversation"):
        st.session_state.messages = []
        st.rerun()

# ---- Settings Drawer (Provider + Model side-by-side, API Key, Base URL, Save button) ----
with st.expander("⚙️ Model & API settings", expanded=not cfg["ready"]):
    c1, c2 = st.columns([0.9, 1.2])
    with c1:
        sel_provider = st.selectbox(
            "Provider",
            list(PROVIDER_PRESETS.keys()),
            key="provider_select",
            on_change=_on_provider_change,
        )
    with c2:
        sel_model = st.text_input(
            "Model name",
            key="model_input",
            placeholder="openai/gpt-oss-20b",
        )
    sel_key = st.text_input(
        "API Key (kept in this browser session only)",
        type="password",
        value=cfg["api_key"],
        placeholder="Paste your API key (optional for Ollama)",
    )
    sel_url = st.text_input(
        "Base URL",
        key="url_input",
        placeholder="https://api.openai.com/v1",
    )

    sel_temp = st.slider(
        "Temperature (0 = focused · 1 = balanced · 2 = creative)",
        min_value=0.0,
        max_value=2.0,
        value=float(cfg.get("temperature", 0.5)),
        step=0.1,
        key="temp_slider",
    )

    if st.button("Save & Start Chatting", type="primary", use_container_width=True):
        ok_url, url_or_err = validate_base_url(sel_url)
        is_local = sel_provider == "Ollama (Local)" or url_or_err.startswith(
            ("http://localhost", "http://127.0.0.1")
        )
        if not ok_url:
            st.error(url_or_err)
        elif not sel_model.strip():
            st.error("Please enter a model name.")
        elif not sel_key.strip() and not is_local:
            st.error("Please enter your API key (or choose Ollama for local models).")
        else:
            st.session_state.cfg = {
                "provider": sel_provider,
                "model": sel_model.strip(),
                "base_url": url_or_err,
                "api_key": sel_key.strip(),
                "temperature": float(sel_temp),
                "ready": True,
            }
            st.rerun()

# ---- Chat Log ----
if not st.session_state.messages:
    with st.chat_message("assistant", avatar=":material/auto_awesome:"):
        st.markdown(
            "Ask me anything about **CollabHub** (teams, projects, endorsements, leaderboard, profiles) "
            "or get help with coding, project ideas, interviews, writing, and debugging. "
            "Enter your API key, model, and temperature above to go live."
        )

for msg in st.session_state.messages:
    avatar = ":material/person:" if msg["role"] == "user" else ":material/auto_awesome:"
    with st.chat_message(msg["role"], avatar=avatar):
        st.markdown(msg["content"])
        if msg.get("meta"):
            st.markdown(f'<span class="chat-meta">{html.escape(msg["meta"])}</span>', unsafe_allow_html=True)

# ---- Input & Live LangChain Streaming Call ----
if prompt := st.chat_input("Ask anything..."):
    cfg = st.session_state.cfg
    is_local = cfg["provider"] == "Ollama (Local)" or cfg["base_url"].startswith(
        ("http://localhost", "http://127.0.0.1")
    )
    if not cfg["ready"] or (not cfg["api_key"] and not is_local):
        st.warning("Enter your API key and model name above, then click **Save & Start Chatting**.")
        st.stop()

    ok_url, safe_url = validate_base_url(cfg["base_url"])
    if not ok_url:
        st.error(safe_url)
        st.stop()

    st.session_state.messages.append({"role": "user", "content": prompt})
    with st.chat_message("user", avatar=":material/person:"):
        st.markdown(prompt)

    # Build LangChain message list (system + last 12 turns + current message)
    lc_messages = [SystemMessage(content=SYSTEM_PROMPT)]
    for turn in st.session_state.messages[-13:-1]:
        cls = HumanMessage if turn["role"] == "user" else AIMessage
        lc_messages.append(cls(content=turn["content"]))
    lc_messages.append(HumanMessage(content=prompt))

    llm = ChatOpenAI(
        api_key=cfg["api_key"] or "ollama",
        model=cfg["model"],
        base_url=safe_url,
        temperature=float(cfg.get("temperature", 0.5)),
        timeout=60,
        max_retries=1,
    )

    with st.chat_message("assistant", avatar=":material/auto_awesome:"):
        try:
            usage_meta = {}

            def token_generator():
                for chunk in llm.stream(lc_messages):
                    if getattr(chunk, "usage_metadata", None):
                        usage_meta.update(chunk.usage_metadata)
                    if isinstance(chunk.content, str) and chunk.content:
                        yield chunk.content

            reply = st.write_stream(token_generator())
            total_tokens = usage_meta.get("total_tokens")
            meta = f"{cfg['model']} · {total_tokens} tokens" if total_tokens else cfg["model"]
            st.markdown(f'<span class="chat-meta">{html.escape(meta)}</span>', unsafe_allow_html=True)
            st.session_state.messages.append(
                {"role": "assistant", "content": reply, "meta": meta}
            )
        except Exception as exc:
            err = str(exc)
            if cfg["api_key"] and len(cfg["api_key"]) >= 6:
                err = err.replace(cfg["api_key"], "***")
            low = err.lower()
            if "401" in err or "invalid api key" in low or "authentication" in low or "unauthorized" in low:
                st.error("Authentication failed — check your API key.")
            elif "404" in err or ("model" in low and ("not found" in low or "does not exist" in low)):
                st.error(f"Model '{cfg['model']}' not found for {cfg['provider']}.")
            elif "429" in err or "rate limit" in low or "quota" in low:
                st.error("Rate limit or quota reached on your API key.")
            else:
                st.error(f"Provider error: {err[:240]}")
            st.session_state.messages.pop()
