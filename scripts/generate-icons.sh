#!/bin/bash
# Generate PNG icons from SVG for Chrome Web Store
# Requires: rsvg-convert (from librsvg) or Inkscape
# Install on macOS: brew install librsvg

ICON_DIR="public/icons"
SVG_FILE="$ICON_DIR/icon.svg"

# Check for rsvg-convert
if command -v rsvg-convert &> /dev/null; then
  for size in 16 32 48 128; do
    rsvg-convert -w $size -h $size "$SVG_FILE" > "$ICON_DIR/icon-${size}.png"
    echo "Generated icon-${size}.png"
  done
  echo "Done! All icons generated."
elif command -v convert &> /dev/null; then
  # Fallback to ImageMagick
  for size in 16 32 48 128; do
    convert -background none -resize ${size}x${size} "$SVG_FILE" "$ICON_DIR/icon-${size}.png"
    echo "Generated icon-${size}.png"
  done
  echo "Done! All icons generated."
else
  echo "ERROR: Neither rsvg-convert nor ImageMagick found."
  echo "Install with: brew install librsvg"
  echo ""
  echo "Alternative: Open icon.svg in any image editor and export as:"
  echo "  - icon-16.png (16x16)"
  echo "  - icon-32.png (32x32)"
  echo "  - icon-48.png (48x48)"
  echo "  - icon-128.png (128x128)"
  exit 1
fi
