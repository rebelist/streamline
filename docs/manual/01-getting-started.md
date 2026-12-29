[Manual home](README.md) · Next: [Settings and sync](02-settings.md)

# Getting started

## Install

1. Open the file that matches your Mac and drag **Streamline** to **Applications**.

   | Your Mac | File |
   |---|---|
   | Apple chip (M1 or newer) | `Streamline-<version>-arm64.dmg` |
   | Intel chip | `Streamline-<version>-x64.dmg` |

2. Open Streamline. macOS blocks it the first time, because the app is not notarised by Apple.
3. Go to **System Settings → Privacy & Security** and choose **Open Anyway**.

> [!TIP]
> If macOS says the app is damaged, run this in Terminal and open the app again:
> `xattr -dr com.apple.quarantine /Applications/Streamline.app`

> [!IMPORTANT]
> Only install a copy from someone you trust. Without notarisation, Apple has not checked it.

## Update

Quit Streamline, open the new file and drag it over the old app. Your settings, tokens and data stay. macOS may ask to
let Streamline use its Keychain entry: choose **Always Allow**.

## Look around first

The first screen offers two ways in.

![The welcome screen](images/welcome.png)

Choose **Explore with demo data** to see the whole app with a made-up team. Nothing is connected and nothing is sent
anywhere. To leave, go to **Settings → Data → Leave demo mode**.

## Use your own data

```mermaid
flowchart LR
    A[Connect<br/>your services] --> B[Describe<br/>your team] --> C[Press<br/>Sync now] --> D[Read the<br/>dashboard]
```

The next chapter walks through the first three steps.

---

[Manual home](README.md) · Next: [Settings and sync](02-settings.md)
