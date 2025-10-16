# Semi-Autonomous Versioned Evals

Live Demo: https://weavehacks-three.vercel.app/

Automating AI engineering work for the agentic application layer within traditional software discipline.

## Overview

<img width="1007" height="283" alt="Screenshot 2025-10-12 at 10 22 10 AM" src="https://github.com/user-attachments/assets/2e6e9927-f957-4537-83fa-639ed567e8e5" />

* AI engineers are a scarce resource, and many hours of engineering time are spent iterating on prompts and evals.  
* QA and versioning of enterprise agents often become messy. Evals stored in CSVs or third-party tools are hard to maintain or keep in sync with business logic changes.  
* Product managers lack visibility into changes.

## What this prototype does

* Product managers and QA engineers continue to follow proven software development practices:  
   * Changes are tracked via tickets  
   * Agent code and evals are versioned in Git  
   * Evals run in CI to prevent regressions, with multiple trials to handle non-deterministic variance, and caching to reduce costs
* Automating AI engineering:  
   * Linear tickets trigger Claude Code to open a sandbox and create a PR  
   * Vercel auto-deploys each PR branch  
   * PMs and QA engineers can test the deployed branch and review its eval results  

<img width="1198" height="753" alt="Screenshot 2025-10-13 at 5 54 33 PM" src="https://github.com/user-attachments/assets/3291f5f2-b5ae-4ec3-80f2-b5c8b3402f79" />
