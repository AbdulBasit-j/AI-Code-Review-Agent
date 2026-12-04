# AI Code Review Agent - Frontend

A web-based interface for the AI Code Review Agent.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npm run dev
   ```

3. Open `http://localhost:5173` in your browser.

## Configuration

The frontend uses the following environment variables (set in `.env` or in the UI):

- `GITHUB_TOKEN` - GitHub personal access token
- `ANTHROPIC_API_KEY` - Anthropic API key
- `GITHUB_OWNER` - Repository owner
- `GITHUB_REPO` - Repository name

## Usage

1. Enter your credentials in the settings panel
2. Enter the PR number you want to review
3. Click "Review PR" to start the analysis
4. View results in the formatted output section