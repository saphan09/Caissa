#!/bin/sh
# Mirror the working copy to the shared project folder (without node_modules)
set -e
DEST=/mnt/project-files/caissa
mkdir -p "$DEST"
tar --exclude=./node_modules -cf - . | (cd "$DEST" && tar -xf -)
