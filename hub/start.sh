#!/bin/sh
# Brings the database to this version, then starts. Two at once are fine: Lucid takes a lock.
set -eu
node ace.js migration:run --force --compact-output
exec node bin/server.js
