<p align="center"><img src="ui/logo.svg" width="84" alt="StreamLab logo"></p>
<h1 align="center">StreamLab</h1>
<p align="center"><strong>Inspect, extract and verify supported FreeArc archives on Windows.</strong></p>

<p align="center"><a href="https://github.com/Yerassoulll/StreamLab/raw/refs/heads/main/dist/win-x64/StreamLab.exe"><strong>Download StreamLab.exe · Windows x64</strong></a> · <a href="dist/win-x64/SHA256SUMS">SHA-256</a> · <a href="#try-the-planner">Offline planner</a></p>

## Extract with the Windows app

Requires **Windows x64, Microsoft Edge, .NET Framework 4.8 and [Node.js](https://nodejs.org/) 22.15+ x64** installed in the default Program Files location. This preview is unsigned. Use only trusted archives. Check the downloaded file with `Get-FileHash .\StreamLab.exe` in PowerShell before running it.

1. Open **StreamLab.exe** and select **Choose archive**. Browse or paste a local path.
2. Review the directory, file count and unpacked size. Select **Choose output folder** on a drive with room for all extracted files.
3. Click **Extract & verify**. Wait for **CRC verified** and the output path. StreamLab creates a unique subfolder for each job and keeps the source intact.

The desktop app accepts the single-block `srep+lolz` layout used by the included fixture generator, with stored directory metadata, up to 4,096 files and specific 64 MiB LOLZ profiles. Other archives may be rejected. CRC checks detect corruption but cannot establish who created an archive. Failed jobs may leave partial output. Do not use it.

The EXE embeds the interface, JavaScript engine, native decoder and Loly license. A local Node process serves the window on loopback with a per-session token. The window uses Edge in app mode. Closing the window does not cancel a running extraction. The helper exits after 90 seconds of inactivity once the job and dialogs are finished.

For scripts, use `StreamLab.exe --extract "D:\sample.arc" "D:\Output"` and wait for the process to exit. The destination must already exist. A zero exit code indicates success.

## Experimental space reclamation

Can you unpack an archive when both the archive and its contents won’t fit on the same drive? The research engine explores releasing the processed input ranges on NTFS after each checkpoint.

![Diagram showing the remaining input shrinking as the output grows](docs/space.svg)

> [!WARNING]
> **The experimental NTFS path permanently changes the working archive.** Use disposable copies of synthetic data only. A checkpoint cannot restore discarded bytes. The Windows app uses the shared decoder in source-preserving mode. It does not enable sparse reclamation or checkpoint resume.

[Try the planner](#try-the-planner) · [Run the tests](#run-the-tests) · [How it works](#how-it-works) · [Build the helpers](#build-the-helpers) · [Source guide](#source-guide)

## Try the planner

[Download the project ZIP](https://github.com/Yerassoulll/StreamLab/archive/refs/heads/main.zip), extract it and open **ui/index.html** in Edge, Firefox or Chrome. No installation or server required.

![StreamLab planner showing an example archive and disk space comparison](docs/planner.png)

1. Explore the demo or drop a compatible FreeArc file into the window.
2. Enter the free space on the drive in GiB. The planner compares the output size with an optimistic minimum for streaming.
3. Use **Save report** to download a JSON estimate. Reports contain file names and sizes. Review them before sharing.

The planner reads directory metadata locally. It never extracts files, sends data over the network or changes the archive. It assumes a fully allocated source archive. The estimate cannot guarantee enough peak space or verify compressed data.

## What works today

Both modes share the LOLZ decoder, SREP reference handling, output layout and per-file CRC checks. Only the experimental engine uses the journal and sparse helper described below.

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

### Package and test the desktop app

After building the helpers, run `./package.ps1` from the project root. The script uses the Windows .NET Framework compiler and writes **dist/win-x64/StreamLab.exe**. A fresh build can have a different hash from the published binary.

For a reproducible integration test, supply a trusted Loly encoder separately. Run the following in PowerShell, replacing the encoder path as needed.

~~~powershell
$fixtures = node fixtures.cjs 'C:\Tools\loly.exe'
node verify-desktop.cjs $fixtures
~~~

These tests generate local data in a new temporary folder. They compare 64 and 72 MiB outputs byte for byte, including a backward reference, Unicode names and an empty file. They also check CRC failure, unsafe paths and unchanged source hashes. Allow about 400 MiB of free space. The fixture folder remains available for inspection.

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
