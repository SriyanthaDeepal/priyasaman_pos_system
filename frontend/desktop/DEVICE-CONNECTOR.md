# Priyasaman Device Connector — Windows receipt printers

Use this optional companion process when the POS runs in Chrome and your USB printer appears in Windows **Printers & scanners**. Keep the manufacturer's existing Windows driver. The Electron desktop POS already uses the native printer bridge and does not need this separate process.

## One-time setup (development/source distribution)

1. On the POS computer, check that Windows can print to the physical receipt printer.
2. Open a terminal in the repository's `frontend` directory. Install the project's dependencies (including Electron): `npm ci`.
3. Start the connector, replacing the example origin with the exact origin of the deployed POS from Chrome's address bar (scheme + host + port, no path or trailing slash):
   ```powershell
   npm run device-connector -- --origin https://your-pos.example
   ```
   Alternatively, double-click `frontend/desktop/start-device-connector.cmd` after installing dependencies and enter the origin when prompted. For local development, use the actual loopback origin, e.g. `http://localhost:5173`.
4. The console displays a local pairing code. In Chrome, open the POS directly (not inside a restricted iframe). Under Settings → Device Connection → Receipt Printer, choose **Specific installed printer (Connector)**. Enter the pairing code and choose **Pair connector**. If Chrome requests local/loopback network permission, allow it for the trusted POS origin.
5. Select the installed physical printer, **58 mm** or **80 mm**, enable automatic printing, and save. Test printing is optional; it uses the actual receipt template and sends it directly to the selected driver without invoking Chrome's print preview.
6. Leave the connector running when using browser-based driver printing. Restart using the same command after restarting Windows; the persisted code and printer selection are reused. Do not share the code. To revoke it, stop the process, delete the pairing-token.txt file in the connector's Electron user data directory and restart/pair again.

This is a source-run connector, not yet a signed Windows installer or a Windows service. An installed Electron desktop POS can print independently. Do not disable browser security or replace a functioning printer driver just to use WebUSB.

## Chrome system default printer (no connector)

For a dedicated POS computer with Chrome 144 or later, select **USB / System printer (Default)** in Device Connection. Choose the physical receipt printer as the Windows default (turn off Windows automatic default-printer management if needed), set its printer preferences to the actual roll size and copies, and select the same paper size in the POS. Test print works immediately; without silent printing configured, Chrome displays its ordinary print dialog. Chrome does not allow websites to enumerate or verify the default printer or manage its print copies. On Electron, the physical default queue is resolved natively.

To suppress the browser preview on a dedicated checkout PC, an administrator may configure the Chrome policies [SilentPrintingEnabled](https://chromeenterprise.google/policies/silent-printing-enabled/) and [PrintPreviewUseSystemDefaultPrinter](https://chromeenterprise.google/policies/print-preview-use-system-default-printer/). Enable both, restart Chrome if needed, and check `chrome://policy`. This is an optional manual Chrome setup; it affects other printing in that Chrome installation too. Confirm the destination is the physical printer, not Save as PDF. Never apply this silently to a shared browser. A completed browser print request does not certify that a receipt printed (including if the dialog was cancelled). For individual printer selection or separate receipt/report destinations, use the existing connector or desktop application.

## Optional lightweight Windows USB status connector (no Electron)

For the browser's **USB / System printer (Default)** mode, use this read-only companion to keep the physical status indicator accurate when Chrome loses WebUSB permission. It uses Node.js and Windows PowerShell, not Electron, and does not submit print jobs or change printer drivers.

1. Start `frontend/desktop/start-device-status.cmd` on the Windows POS computer (Node.js must be installed), or run `node desktop/device-status-connector.cjs` from `frontend`.
2. On first run, paste the trusted POS website URL. The connector saves its exact origin for later starts and displays a local pairing code.
3. Keep the current **USB / System printer (Default)** connection and the existing Windows default printer. In Settings → Device Connection → Receipt Printer, enter the status connector's code and select **Pair connector**. Allow Chrome local network access if prompted.
4. If this is a new terminal with no saved USB identity, use **Identify devices** once to select the physical USB printer. Existing identified printers reuse their saved vendor/product and serial identity. No test print is required.
5. Keep the connector running. It responds to physical plug/unplug checks even if Chrome has revoked WebUSB permission. Restart it after Windows restarts, or place a shortcut to the CMD launcher in the Windows Startup folder. The saved origin and pairing code are reused. No registry changes are needed.

The status connector listens only on loopback port 17655, verifies the exact trusted HTTPS origin and a local random bearer token, and only exposes a health check and a matching USB presence result. It reads currently present Windows Plug and Play USB devices; it does not report paper, spooler, or print success. If identical devices cannot be distinguished, the result is unknown. The original print connector on port 17654 remains separate and unchanged. No unrestricted origins are allowed. If the POS domain changes, restart with `--origin https://new-pos.example` and pair that site explicitly.

## Connection modes

The first connection option is for ordinary Windows USB printers; its test uses the Windows default print destination without the local connector. The old System printer, USB (Windows driver), and Network connection values continue to use their saved named queue; the settings present them as Specific installed printer (Connector). No saved connection is redirected silently. Use the explicit normal USB switch and save if changing modes.

- **USB / System printer (Default)**: browser print using the Chrome/OS default, or the native default queue in Electron; optional read-only Windows status connector for the indicator.
- **Specific installed printer (Connector)**: local connector lists installed print queues and submits silent jobs via Electron. A driver-managed network printer can also be selected here. Installed queue presence is not a guarantee of power/paper/spooler delivery.
- **USB (Serial / COM)**: direct Chrome Web Serial for ESC/POS serial devices.
- **USB (WebUSB)**: direct Chrome WebUSB only for compatible ESC/POS devices exposing a printer-class bulk output endpoint and permitting raw USB access. Windows USB printer drivers commonly own the interface; use the ordinary system-default mode or the named installed-printer connector instead.
- **Bluetooth**: existing paired Classic SPP Web Serial method; select outgoing COM if appropriate. BLE-only proprietary devices need their own protocol.

Explicit permission to identify a direct device may be needed once or again if Chrome loses permission. Identical/unidentified ports cannot always be restored safely.

## Security / print semantics

The connector listens only on 127.0.0.1:17654, accepts requests from the exact configured origin, and requires a randomly generated local bearer token. Requests are bounded and one print job is accepted at a time. Print content uses the existing sandboxed, isolated, network-disabled renderer. A selected installed printer is mandatory; built-in virtual PDF/Fax queues are omitted. Successful submission is not proof that paper printed. Jobs are never automatically repeated after an uncertain error. The POS uses regular report/document print requests; Chrome silent printing may also suppress their dialogs. Receipt jobs use the selected explicit connection route.
