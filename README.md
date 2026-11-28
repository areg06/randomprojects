# Random Projects

A collection of small, independent projects by [Areg](https://github.com/areg06).

**Project chooser:** https://areg06.github.io/randomprojects/

## Projects

| Project | What it is | Open it |
| --- | --- | --- |
| **Բլոտի դպրոց · Blot School** | Armenian Blot lessons, strategy challenges, and solo games with a coach. Saves learning progress and unfinished matches in your browser. | [Play on the web](https://areg06.github.io/randomprojects/blot/) · [Setup and source](blot/README.md) |
| **Նաիրի · Nairi Keyboard** | A native Armenian keyboard and companion app for iPhone, built with SwiftUI. Requires Xcode to build and install; it is not a browser app. | [Source and installation guide](keyboard/README.md) |

## Run locally

The root project chooser is plain HTML, CSS, and JavaScript. To build and preview the complete site, including Blot:

```sh
npm ci --prefix blot
npm run build
npm run preview
```

Open http://localhost:5180. The build creates `_site/`, with the chooser at its root and the compiled game in `_site/blot/`.

To run Blot with live development updates:

```sh
cd blot
npm install
npm run dev
```

See each project's README for its own build and test commands. The native keyboard runs through Xcode, rather than the root web server.

## GitHub Pages layout

The published site keeps the project chooser at `/randomprojects/` and the built Blot app at `/randomprojects/blot/`. The Pages workflow builds the web app and publishes only the static website files. Project source, native projects, dependencies, local build products, and test output stay out of the published website bundle.

Blot's automatic progress and match saves belong to the browser and website origin where you play. Keep using the published address to return to the same saves. Use Blot's backup controls to transfer progress to another browser or device.

## Add another project

1. Create a new directory for the project, with its own README and any build instructions.
2. Add a card in the root `index.html`. Use a relative project link such as `./my-project/` for a hosted web app, or link to its source for a native app.
3. Update the filter counts and add the project's static build output to the Pages workflow if it has a build step.
4. Commit and push. GitHub Actions rebuilds and deploys the site.

The root portal has no framework, package installation, third-party font, or external runtime dependency.
