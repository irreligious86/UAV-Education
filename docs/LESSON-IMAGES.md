# Lesson header images (trial, 7 December 2026)

Alex asked to try a lesson image instead of the drawn diagrams: "стилизовать каждый урок изображением из интернета
согласно тематике урока", free licences only, the author named under the picture, a wide band at the top of the
lesson. The lessons that carry it are listed under "Credits" below; Alex approves each one before the next is made. If it does not earn its place, the
rollback is three lines: drop the `image:` block from the two lessons' front matter (RU and EN) and delete
`assets/img/lessons/`.

## What the file is

Not a photograph. A photograph fights eleven themes at once: it keeps its own colours, it is bright against a dark
page and dark against a light one, and a 1600 px JPEG costs more than the lesson's text. So the band shows a
**line-art mask** made from the photograph:

- RGBA WebP, 1200 px wide, white RGB, **alpha = Sobel edge strength** of the photo, quantised to 5 levels (that is
  what keeps the file near 100 KB);
- the page paints it with the section hue (`--sec`, `assets/site.css`), so it is drawn in the theme's own colour and
  cannot be out of key in any of the eleven themes;
- `mask` with `contain`, not `cover`: the object has to stay readable. A full-width band with `cover` crops a motor
  to a stripe of metal.
- a 56 px grid and a fade to the surface colour sit over it, the same furniture as the rest of the UI;
- browsers without `mask-image` are given nothing instead of a flat rectangle (`@supports not`).

The drawing is a derivative work of the photograph, so the credit line keeps the photograph's author and licence.

## Front matter

```yaml
image:
  src: f-motors-esc.webp            # a file in assets/img/lessons/, missing file = no band, no error
  alt: "Статор бесколлекторного мотора: обмотки на зубцах, в центре подшипниковый узел"
  caption: "Обмотки статора бесколлекторного мотора"
  author: Medvedev
  license: CC BY-SA 3.0
  license_url: https://creativecommons.org/licenses/by-sa/3.0
  source_url: https://commons.wikimedia.org/wiki/File:Stator_Winding_of_a_BLDC_Motor.jpg
```

`scripts/build_site.py` (`module_hero`) reads the block, checks the file is there and writes the band between the
breadcrumb and the lesson title. The English mirror carries the same block, so the EN file stays two lines longer
than the Russian one (`docs/I18N.md`) and `i18n.source_hash` is updated with it.

## Credits

| Lesson | Picture | Author | Licence | Source |
|---|---|---|---|---|
| f-motors-esc | stator of a brushless motor | Medvedev | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Stator_Winding_of_a_BLDC_Motor.jpg |
| f-micro-whoop | Meteor65 whoop | SokilFPV | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Whoop_drone_Meteor65.jpg |
| f-aero-props | propeller on a motor, side view | Ali.yusuf7 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Propeller_of_a_Quadcopter_-_Side_view.jpg |

## Rules for adding more

1. **Wikimedia Commons or Unsplash only**, and only a licence that allows a derivative with attribution. Check the
   file page itself, not a search result; `CC BY-SA` means the credit keeps the licence name and a link to it.
2. Fetching from Wikimedia needs a User-Agent with contact information (a bare one gets HTTP 429); the repository URL
   does. Never put an account e-mail in it.
3. The picture must be of the thing the lesson is about, not an illustration of the mood. A whoop lesson gets a whoop.
4. Build the mask from the largest version available, crop to about 0.60–0.62 of the height first, and keep the file
   under about 150 KB. `assets/img/lessons/` is left out of the service worker's precache (`write_pwa`): the band is
   decoration and must not cost an offline install.
5. `alt` describes what is drawn, for a student with a screen reader; `caption` is the one line under the band.
