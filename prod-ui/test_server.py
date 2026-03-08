"""Smoke tests for prod-ui."""

import pytest


def test_readme_smoke():
    """Verify README contains expected sections."""
    import os
    readme_path = "README.md"
    with open(readme_path) as f:
        content = f.read()

    assert "# Prod UI" in content
    assert "## Start" in content
    assert "## Tests" in content
    assert "## Safety" in content


def test_server_import():
    """Verify server.py can be imported."""
    import server
    assert hasattr(server, "ROOT")