#!/bin/bash

# Read GITHUB_TOKEN from .env and update it on Vercel Preview
GITHUB_TOKEN=$(grep "^GITHUB_TOKEN=" .env | cut -d'=' -f2-)

echo "Updating GITHUB_TOKEN on Vercel Preview environment..."
echo "$GITHUB_TOKEN" | vercel env add GITHUB_TOKEN preview

echo "Done! Redeploy to apply changes."
