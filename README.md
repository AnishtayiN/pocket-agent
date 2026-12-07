# Aura — آورا

**Aura** is an Android AI agent app with a Windows Electron edition. It combines a cloud AI model with practical on-device tools.

## Features (v9.5.1)

- Persian RTL interface and live 3D mascot on Android and Windows.
- Markdown rendering with raw HTML escaped and unsafe links disabled.
- Windows Electron navigation and file-opening guards, plus bounded network responses.
- Existing chat, memory, tools and settings retained.

## Windows edition (v9.5.1)

The Windows edition is built with Electron and Three.js. CI produces an installer (`Aura-Setup-v9.5.1.exe`) and portable build (`Aura-Portable-v9.5.1.exe`) when a matching release tag is pushed.

## Android

Build the Android app with Gradle; the release workflow runs unit tests before assembling the APK.

## Architecture

- Android: Kotlin + Jetpack Compose.
- Windows: Electron + Three.js.
- Persian copy is maintained in the source language.
