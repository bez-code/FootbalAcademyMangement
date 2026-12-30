#!/bin/sh
# Only for the local Karma test suite in restricted macOS environments.
exec "$KARMA_SHELL" --single-process --disable-gpu "$@"
