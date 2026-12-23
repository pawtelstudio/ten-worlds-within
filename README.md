# Ten Worlds Within

[![An arch overlooks the Italian coast beside an open passport](assets/cover.jpg)](https://pawtelstudio.github.io/ten-worlds-within/)

**[Explore the atlas](https://pawtelstudio.github.io/ten-worlds-within/#explore)** · [See the passport film](https://pawtelstudio.github.io/ten-worlds-within/#tour) · [Watch the original](https://pawtelstudio.github.io/ten-worlds-within/#watch)

Look closely at the north-west coast of Italy. That tiny arch on the map opens onto a street. In a shop window, a painting holds a lake. How far can you go before you find your way back?

## Try it

1. Choose **Start exploring**. Point at the arch and turn the mouse wheel, or spread two fingers around it. Drag to move across the page. Zooming into a different detail lets you look around.
2. Follow the picture inside the arch. When the next world opens, its stamp briefly appears beside the count. Open **Passport** to see your collection.
3. Choose **Need a hint?** if you lose the trail. Use **Back** to revisit a world. **Reset** returns to the atlas and keeps your stamps. **Clear stamps** inside the passport asks for confirmation.

With the picture focused, use **+** and **−** to zoom, and the arrow keys to pan. Escape closes the passport. The collection stays in this browser on this site when local storage is available. You can also explore without saving.

## Four ways to follow the same route

| Mode | What you control |
| --- | --- |
| [True Explore](https://pawtelstudio.github.io/ten-worlds-within/#explore) | Where you look, how far you zoom and which details you discover. This is where you earn the ten stamps. |
| [Guided Journey](https://pawtelstudio.github.io/ten-worlds-within/guided/#explore) | Scrub along the camera path at your own pace, in either direction. |
| [Passport film](https://pawtelstudio.github.io/ten-worlds-within/#tour) | Watch a one-minute, hands-free tour with stamps appearing alongside the pictures. This presentation has its own sample passport. |
| [Watch](https://pawtelstudio.github.io/ten-worlds-within/#watch) | Play *One Journey Leads to Another*, the original portrait film with hand gestures and sound. |

The two films have piano, ambient sound and no dialogue. Each has a text description on the page. Neither changes your collection.

## How a stamp is earned

Each illustration contains a small, precisely aligned part of the next scene. The viewer maps the current position and magnification into that scene and checks whether it can draw the same view. If the required tiles are still arriving, it keeps the current picture. A stamp is recorded only once a forward crossing succeeds. Moving back and crossing again never adds a duplicate.

The viewer uses JavaScript, Canvas 2D and tiled WebP images. Guided Journey reads indexed groups of frames. The site runs in a browser with no account, API key, build step or external AI service. The page uses local storage for stamp identifiers and includes no analytics. The hosting provider handles ordinary web requests.

## Run locally

From the repository root, serve the files using a static HTTP server. With Python 3 installed, the command below starts a local preview. Open the address it prints.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

The guided viewer fetches local assets over HTTP. Opening the HTML file directly may block those requests.

## Credits and use

Concept, art direction, choice of transitions and review by **Pawtel Studio**. AI tools assisted with the illustrations. OpenAI Codex assisted with the renderer, spatial viewer, passport and verification. The music and effects were synthesized for this project.

This repository contains the browser exhibition and viewing copies. No open-source or asset reuse license is granted. Please contact Pawtel Studio before reusing the illustrations, films, stamps or soundtrack.
