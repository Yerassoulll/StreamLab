<p align="center"><img src="ui/logo.svg" width="84" alt="StreamLab logo"></p>
<h1 align="center">StreamLab</h1>
<p align="center"><strong>Archive space planning and experimental extraction for Windows NTFS</strong></p>

**Can you unpack an archive when the archive and its contents won’t fit on the same drive?**

StreamLab is a Windows prototype that reclaims disk space **during extraction**. As it writes files, it asks NTFS to release the parts of the working archive it has already processed. The next files can use that space.

![StreamLab on NTFS. With each checkpoint, the unread archive shrinks and extracted files grow.](docs/space.svg)

> [!WARNING]
> **Extraction permanently changes the working archive.** Use disposable copies of synthetic data only. Keep the original elsewhere. A checkpoint can help resume extraction, but it cannot restore discarded bytes.

[Try the planner](#try-the-planner) · [Run the tests](#run-the-tests) · [How it works](#how-it-works) · [Build the helpers](#build-the-helpers) · [Source guide](#source-guide)

## Try the planner

[Download the project ZIP](https://github.com/Yerassoulll/StreamLab/archive/refs/heads/main.zip), extract it and open **ui/index.html** in Edge, Firefox or Chrome. No installation or server required.

![StreamLab planner showing an example archive and disk space comparison](docs/planner.png)

1. Explore the demo or drop a compatible FreeArc file into the window.
2. Enter the free space on the drive in GiB. The planner compares the output size with an optimistic minimum for streaming.
3. Use **Save report** to download a JSON estimate. Reports contain file names and sizes. Review them before sharing.

The planner reads directory metadata locally. It never extracts files, sends data over the network or changes the archive. It assumes a fully allocated source archive. The estimate cannot guarantee enough peak space or verify compressed data.

## What works today

The engine handles a narrow set of **FreeArc** archives with a single `srep+lolz` block and supported LOLZ headers. This repository includes the engine, two Windows helpers and a small test suite. There is no general-purpose unpack command or installer yet.

**Will it fit?** That depends on when disk space becomes available. If a block expands to 600 MiB, the drive must hold those 600 MiB before StreamLab can release the corresponding input. Allow extra space for the 64 MiB journal, metadata and filesystem overhead. The final files must still fit on the drive.

## Run the tests

Use **Node.js 22.15+** with `node:zlib.crc32`. From the repository root, run

```sh
node --test test.cjs
```

No npm install, native build or personal archive is needed. The seven tests cover

- browser directory parsing, damaged metadata and space estimates
- reading a synthetic archive directory and rejecting a damaged footer
- rejecting unsafe paths, reserved device names and case collisions
- checking LOLZ header compatibility
- recovering the previous checkpoint after a simulated partial write

The recovery test uses a temporary journal. It does not simulate a physical power failure or validate an entire extraction.

## How it works

1. **Decode.** Verify the input frame, decode the LOLZ record and reconstruct SREP data.
2. **Write.** Place bytes in the output tree, check completed files against their CRCs and flush the output.
3. **Checkpoint.** Save progress, pending references and leftover bytes in alternating 32 MiB journal slots. Verify the new slot before proceeding.
4. **Release.** Mark the working archive as sparse and ask NTFS to free the processed range. The file can keep its original length while using less space on disk.

On resume, the engine checks both journal slots and selects the newest valid entry. A full run requires a compatible input, a verified catalog, expected checksums and a dedicated workspace. Do not use untrusted archives or manifests.

## Build the helpers

On **Windows x64**, install **Zig 0.14.1** and run this command in PowerShell from the repository root.

```powershell
./build.ps1
```

Use `-Zig` to specify the compiler path if needed. The build produces `record.exe` and `sparse9.exe`. Building the helpers does not start extraction.

## Source guide

| Start here | What to look for |
| --- | --- |
| [Extraction loop](engine13.cjs) | Ordering of writes, checkpoints and space reclamation |
| [Journal](journal9.cjs) | Slot selection and SHA-256 integrity checks |
| [NTFS helper](sparse9.c) | Sparse files, range alignment and allocated size |
| [Container](arc10.cjs) · [Paths](tree11.cjs) · [Profiles](compat13.cjs) | Supported archive layout and input checks |
| [Record reader](record.cjs) · [Decoder bridge](record.c) · [Loly](src/c) | LOLZ framing and decoding |
| [Tests](test.cjs) | Small, reproducible examples |

## Contributing

A useful first contribution is a synthetic test case for a malformed archive or interrupted write. [Open an issue](https://github.com/Yerassoulll/StreamLab/issues) with the expected result, actual result and steps to reproduce. Leave out personal files, local paths and private archives.

## Credits and licensing

The Loly decoder in [src/c](src/c) is by Yade Bravo (YadeWira) and is distributed under its [MIT license](src/c/LICENSE). The rest of StreamLab has no separate license yet.
