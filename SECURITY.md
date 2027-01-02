# Security Policy

Hai is designed to be local-first and offline: nothing you type, draw, open, or study leaves your computer. The Electron desktop app runs with `contextIsolation: true` and `sandbox: true`, blocks arbitrary navigation, and validates incoming `hai://` links against dictionary entries.

## Supported Versions

Security fixes are released for the latest version of Hai on `main`.

## Reporting a Vulnerability

Please **do not** open a public issue for a security vulnerability. Instead, use [GitHub Private Vulnerability Reporting](https://github.com/nohov/hai-dictionary/security/advisories/new) so we can investigate and ship a fix before public disclosure.
