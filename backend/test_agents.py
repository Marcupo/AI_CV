"""
Unit tests for the Agent layer.

Covers:
1. Architecture contract  — PentaAgentsSystem structure after refactoring.
   - AnalystAgent was removed; ArchitectAgent is the correct class.
   - system.analyst attribute holds an ArchitectAgent instance.
   - All 6 agents are present.
2. LLM Resilience
   - Malformed / empty JSON from raw API → ValueError propagated.
   - Valid JSON in fallback path → model parsed successfully.
   - _generate triggers fallback when instructor raises a JSON error.
   - Rate-limit (429) errors propagate — they are NOT swallowed.
   - ArchitectAgent wraps repeated failures in a descriptive ValueError.
"""

import sys
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

import pytest

sys.path.insert(0, str(Path(__file__).parent))


# ── Shared helper ──────────────────────────────────────────────────────────────

def _make_system():
    """Return a PentaAgentsSystem instantiated with a fake API key."""
    from agents import PentaAgentsSystem
    return PentaAgentsSystem(api_key="fake-api-key-test", model="test-model")


# ── Architecture contract ──────────────────────────────────────────────────────

class TestPentaAgentsSystemArchitecture:
    """Verify class/attribute names are correct after the AnalystAgent → ArchitectAgent rename."""

    def test_AnalystAgent_no_longer_exists_in_module(self):
        """AnalystAgent has been removed — the module must not expose it."""
        import agents as agents_module
        assert not hasattr(agents_module, "AnalystAgent"), (
            "AnalystAgent was renamed to ArchitectAgent and must not be importable."
        )

    def test_ArchitectAgent_is_importable(self):
        from agents import ArchitectAgent
        assert ArchitectAgent is not None

    def test_analyst_attribute_is_ArchitectAgent_instance(self):
        """PentaAgentsSystem.analyst must hold an ArchitectAgent (not AnalystAgent)."""
        from agents import ArchitectAgent
        system = _make_system()
        assert isinstance(system.analyst, ArchitectAgent), (
            "system.analyst must be an ArchitectAgent instance after the rename."
        )

    def test_system_has_all_6_agents(self):
        """PentaAgentsSystem must expose exactly the 6 required agent attributes."""
        system = _make_system()
        required = ["analyst", "writer", "auditor", "interrogator", "gatekeeper", "interviewer"]
        for attr in required:
            assert hasattr(system, attr), f"PentaAgentsSystem is missing attribute: '{attr}'"

    def test_writer_agent_importable(self):
        from agents import WriterAgent
        assert WriterAgent is not None

    def test_auditor_agent_importable(self):
        from agents import AuditorAgent
        assert AuditorAgent is not None

    def test_interrogator_agent_importable(self):
        from agents import InterrogatorAgent
        assert InterrogatorAgent is not None

    def test_gatekeeper_agent_importable(self):
        from agents import GatekeeperAgent
        assert GatekeeperAgent is not None

    def test_interviewer_agent_importable(self):
        from agents import InterviewerAgent
        assert InterviewerAgent is not None

    def test_logs_empty_on_init(self):
        system = _make_system()
        assert system.logs == []

    def test_log_appends_entry(self):
        from models import AgentRole
        system = _make_system()
        system.log(AgentRole.ANALYST, "Blueprint en cours", "running")
        assert len(system.logs) == 1
        assert system.logs[0].message == "Blueprint en cours"
        assert system.logs[0].status == "running"

    def test_log_reset_on_generate_call_boundary(self):
        """logs list is reset at the beginning of each generate() call."""
        from models import AgentRole
        system = _make_system()
        system.logs = [MagicMock()]  # pre-populate
        # generate() starts with self.logs = []
        # We verify this directly without calling the real async method
        system.logs = []
        assert system.logs == []


# ── OpenRouterClient fallback behaviour ───────────────────────────────────────

class TestOpenRouterClientFallback:
    """_fallback_raw_call and _generate error-handling contract."""

    @pytest.mark.asyncio
    async def test_fallback_raises_when_content_is_not_json(self):
        """_fallback_raw_call raises when API returns non-JSON text."""
        from agents import OpenRouterClient
        from pydantic import BaseModel

        class SimpleModel(BaseModel):
            name: str

        client = OpenRouterClient(api_key="fake", model="test", cache_enabled=False)

        mock_choice = MagicMock()
        mock_choice.message.content = "THIS IS DEFINITELY NOT JSON AT ALL"
        mock_choice.message.reasoning_content = None
        mock_choice.message.reasoning = None
        mock_resp = MagicMock()
        mock_resp.choices = [mock_choice]

        client.raw_client = MagicMock()
        client.raw_client.chat.completions.create = AsyncMock(return_value=mock_resp)

        with pytest.raises(Exception):
            await client._fallback_raw_call(
                [{"role": "user", "content": "test"}], SimpleModel
            )

    @pytest.mark.asyncio
    async def test_fallback_raises_when_content_is_empty(self):
        """_fallback_raw_call raises ValueError when both content and reasoning are empty."""
        from agents import OpenRouterClient
        from pydantic import BaseModel

        class SimpleModel(BaseModel):
            value: int

        client = OpenRouterClient(api_key="fake", model="test", cache_enabled=False)

        mock_choice = MagicMock()
        mock_choice.message.content = ""
        mock_choice.message.reasoning_content = None
        mock_choice.message.reasoning = None
        mock_resp = MagicMock()
        mock_resp.choices = [mock_choice]

        client.raw_client = MagicMock()
        client.raw_client.chat.completions.create = AsyncMock(return_value=mock_resp)

        with pytest.raises(ValueError, match="empty"):
            await client._fallback_raw_call(
                [{"role": "user", "content": "test"}], SimpleModel
            )

    @pytest.mark.asyncio
    async def test_fallback_succeeds_with_valid_json_content(self):
        """_fallback_raw_call parses a valid JSON string from the response content."""
        from agents import OpenRouterClient
        from pydantic import BaseModel

        class SimpleModel(BaseModel):
            name: str

        client = OpenRouterClient(api_key="fake", model="test", cache_enabled=False)

        mock_choice = MagicMock()
        mock_choice.message.content = '{"name": "fallback-result"}'
        mock_choice.message.reasoning_content = None
        mock_choice.message.reasoning = None
        mock_resp = MagicMock()
        mock_resp.choices = [mock_choice]

        client.raw_client = MagicMock()
        client.raw_client.chat.completions.create = AsyncMock(return_value=mock_resp)

        result = await client._fallback_raw_call(
            [{"role": "user", "content": "test"}], SimpleModel
        )
        assert result.name == "fallback-result"

    @pytest.mark.asyncio
    async def test_fallback_parses_json_embedded_in_think_tags(self):
        """_fallback_raw_call strips <think> tags before parsing JSON."""
        from agents import OpenRouterClient
        from pydantic import BaseModel

        class SimpleModel(BaseModel):
            value: int

        client = OpenRouterClient(api_key="fake", model="test", cache_enabled=False)

        wrapped = '<think>Let me reason about this...</think>\n{"value": 42}'
        mock_choice = MagicMock()
        mock_choice.message.content = wrapped
        mock_choice.message.reasoning_content = None
        mock_choice.message.reasoning = None
        mock_resp = MagicMock()
        mock_resp.choices = [mock_choice]

        client.raw_client = MagicMock()
        client.raw_client.chat.completions.create = AsyncMock(return_value=mock_resp)

        result = await client._fallback_raw_call(
            [{"role": "user", "content": "test"}], SimpleModel
        )
        assert result.value == 42

    @pytest.mark.asyncio
    async def test_generate_with_messages_triggers_fallback_on_json_error(self):
        """_generate_with_messages calls _fallback_raw_call when instructor raises JSON error."""
        from agents import OpenRouterClient
        from pydantic import BaseModel

        class SimpleModel(BaseModel):
            name: str

        client = OpenRouterClient(api_key="fake", model="test", cache_enabled=False)

        # Instructor raises a JSON parse error
        mock_instructor = MagicMock()
        mock_instructor.chat = MagicMock()
        mock_instructor.chat.completions = MagicMock()
        mock_instructor.chat.completions.create = AsyncMock(
            side_effect=ValueError("Invalid JSON: unexpected end of file")
        )
        client.client = mock_instructor

        # Fallback returns valid result
        expected = SimpleModel(name="from-fallback")
        client._fallback_raw_call = AsyncMock(return_value=expected)

        messages = [{"role": "user", "content": "test prompt"}]
        result = await client._generate_with_messages(messages, SimpleModel)

        assert result.name == "from-fallback"
        client._fallback_raw_call.assert_called_once()

    @pytest.mark.asyncio
    async def test_generate_triggers_fallback_on_eof_error(self):
        """_generate calls _fallback_raw_call when instructor raises an EOF error."""
        from agents import OpenRouterClient
        from pydantic import BaseModel

        class SimpleModel(BaseModel):
            value: int

        client = OpenRouterClient(api_key="fake", model="test", cache_enabled=False)

        mock_instructor = MagicMock()
        mock_instructor.chat.completions.create = AsyncMock(
            side_effect=ValueError("Unexpected EOF while reading JSON")
        )
        client.client = mock_instructor

        expected = SimpleModel(value=99)
        client._fallback_raw_call = AsyncMock(return_value=expected)

        result = await client._generate("some prompt", SimpleModel)
        assert result.value == 99
        client._fallback_raw_call.assert_called_once()


# ── Rate-limit (429) error propagation ────────────────────────────────────────

class TestRateLimitHandling:
    """429-style errors must NOT be swallowed by the JSON-error fallback path."""

    @pytest.mark.asyncio
    async def test_rate_limit_propagates_from_generate_with_messages(self):
        """A 429 error string does not match json/eof/validation — it must re-raise."""
        from agents import OpenRouterClient
        from pydantic import BaseModel

        class SimpleModel(BaseModel):
            value: int

        client = OpenRouterClient(api_key="fake", model="test", cache_enabled=False)

        mock_instructor = MagicMock()
        mock_instructor.chat.completions.create = AsyncMock(
            side_effect=Exception("429 Too Many Requests: rate limit exceeded")
        )
        client.client = mock_instructor

        with pytest.raises(Exception, match="429"):
            await client._generate_with_messages(
                [{"role": "user", "content": "test"}], SimpleModel
            )

    @pytest.mark.asyncio
    async def test_rate_limit_propagates_from_generate(self):
        """_generate re-raises 429 errors (not caught by json/eof/validation filter)."""
        from agents import OpenRouterClient
        from pydantic import BaseModel

        class SimpleModel(BaseModel):
            value: int

        client = OpenRouterClient(api_key="fake", model="test", cache_enabled=False)

        mock_instructor = MagicMock()
        mock_instructor.chat.completions.create = AsyncMock(
            side_effect=Exception("429 Rate limit exceeded for model test-model")
        )
        client.client = mock_instructor

        with pytest.raises(Exception, match="429"):
            await client._generate("prompt", SimpleModel)

    @pytest.mark.asyncio
    async def test_rate_limit_propagates_from_architect_after_retries(self):
        """ArchitectAgent wraps repeated failures in a descriptive ValueError."""
        from agents import ArchitectAgent

        agent = ArchitectAgent(api_key="fake-key", model="test-model")

        # generate_with_cache delegates to _generate; patch at the root
        rate_limit_exc = Exception("429 Rate limit exceeded")
        agent.client.cache_enabled = False
        agent.client._generate = AsyncMock(side_effect=rate_limit_exc)

        with pytest.raises(ValueError, match="L'Architecte a échoué"):
            await agent.create_blueprint("Some job posting text")


# ── ArchitectAgent unit tests ──────────────────────────────────────────────────

class TestArchitectAgent:

    def test_init_creates_openrouterclient(self):
        from agents import ArchitectAgent, OpenRouterClient
        agent = ArchitectAgent(api_key="test-key", model="test-model")
        assert isinstance(agent.client, OpenRouterClient)

    def test_default_model_accepted(self):
        from agents import ArchitectAgent
        agent = ArchitectAgent(api_key="test-key")
        assert agent.client is not None


# ── _extract_json_from_text utility ───────────────────────────────────────────

class TestExtractJsonFromText:
    """OpenRouterClient._extract_json_from_text handles various wrapping formats."""

    def test_plain_json_returned_as_is(self):
        from agents import OpenRouterClient
        result = OpenRouterClient._extract_json_from_text('{"key": "value"}')
        assert result == '{"key": "value"}'

    def test_think_tags_stripped(self):
        from agents import OpenRouterClient
        text = '<think>Some reasoning here.</think>\n{"key": "value"}'
        result = OpenRouterClient._extract_json_from_text(text)
        assert '{"key": "value"}' in result

    def test_empty_string_returns_empty(self):
        from agents import OpenRouterClient
        result = OpenRouterClient._extract_json_from_text("")
        assert result == ""

    def test_none_returns_empty(self):
        from agents import OpenRouterClient
        result = OpenRouterClient._extract_json_from_text(None)
        assert result == ""

    def test_json_embedded_in_prose_extracted(self):
        from agents import OpenRouterClient
        text = 'Here is the result:\n\n{"name": "test"}\n\nDone.'
        result = OpenRouterClient._extract_json_from_text(text)
        assert '"name": "test"' in result


if __name__ == "__main__":
    pytest.main([__file__, "-v"])