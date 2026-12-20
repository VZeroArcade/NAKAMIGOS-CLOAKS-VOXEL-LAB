# Character rights and data sources

Voxel Lab is an independent VZero Arcade community project. It has no affiliation with or endorsement from HiFo Labs, Nakamigos, CLOAKS or MeebCo.

## Before you create

Use the current [Nakamigos terms](https://nakamigos.io/#licenseterms) or [CLOAKS terms](https://nakamigos.io/#cloaks-licenseterms) for the specific character and intended project. Confirm that you are the holder or have appropriate permission. Check any restrictions before sharing a download, using another holder’s character, monetizing a clip or making a new work after a transfer. Use the full character and avoid reusing isolated traits in other works. Review the separate CLOAKS gaming provisions when making a game. Those provisions do not establish blanket permission for standalone animation or model distribution.

The MIT license applies to VZero's original software and demo code. The collection artwork, individual traits, character identities, third-party metadata and brand assets are excluded from that grant. No collection portraits or model library are included. The kit does not verify ownership or issue rights. The confirmation controls are self-attestation.

## Your information

* The Workshop Bot runs offline. The kit does not connect to a wallet, ask for a signature, use analytics or call a paid rendering service.
* Online lookup uses two requests to GitHub’s raw file service for a single ID. GitHub receives the requested paths, including the collection and ID, and ordinary network information such as your IP address. No user-supplied URL is followed. Availability depends on third-party mirrors.
* In local mode the kit reads the two files you select. The kit does not upload them. If you use an external agent, review its data handling separately.
* Output filenames can include your collection and ID. Check your filenames and rendered content before posting. Keep private inputs and exports out of commits.

## Sources and input format

The online option reads public snapshots by Xinglu Lin. They are unofficial mirrors of the original files. The artwork is by HiFo Labs. Review the [official project](https://nakamigos.io/) and [official CLOAKS metadata](https://github.com/Nakamigos-CLOAKS/CLOAKS_Metadata). Access to a mirror does not grant usage rights.

| Collection | Pinned snapshot | Metadata path | Image path |
| --- | --- | --- | --- |
| Nakamigos | [nakamigos-unofficial](https://github.com/linxinglu/nakamigos-unofficial/tree/ac58212264beb4b5fcb2abc69b5f20cdacc3ac04) | `metadata/ID` | `images/ID.png` |
| CLOAKS | [nakamigos-cloaks](https://github.com/linxinglu/nakamigos-cloaks/tree/9ff9523528f190e897e837ee1c52d5dcaa33e178) | `json/ID` | `images/ID.png` |

For offline import, use the original square PNG with opaque background and matching JSON record. The metadata name must read `Nakamigos #ID` or `CLOAKS #ID` with a decimal ID. Preserve the original `attributes` list of `trait_type` and `value` pairs, including Type and CLOAKS Power/Strength. Use a 24–4096 pixel, non-interlaced 8-bit RGB or RGBA PNG up to 4 MiB and metadata up to 64 KiB. The kit checks the record name and format. It cannot establish provenance or prove a locally selected image matches the token.

## Credits

The VZero Arcade Voxel Lab engine and motion system provide the character construction and movement. [MeebCo’s Meebits Kit](https://github.com/MeebCo/meebits-kit) inspired the creator workflow. No Meebits models, motions or add-ons are bundled.
