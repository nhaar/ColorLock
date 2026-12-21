# Summary

A Color Lock (Club Penguin's Mission 11: The Veggie Villain final microgame) practice suite. Allows playing random configurations, loading specific ones, and displays speedrun stats. Also comes with a built-in solver to check the optimal solutions.

# Playing
This is the repository, head over [here](https://nhaar.github.io/ColorLock) to play it.

# Project Overview

This is a static frontend written with no framework in TypeScript. It uses Ruffle to load the Color Lock SWF. There have been slight modifications to the SWF so it can communicate with the web page with metadata and to manipulate which board the SWF loads. The website handles tracking and controlling the game and session information.

# Development

Uses node.js to run the development server.

Install dependencies with `npm install`, then `npm run dev` will run in development mode. It has live reload for HTML, CSS and TS files, but not for other assets.

Updates to the SWF should be reflected in the `flash` directory.