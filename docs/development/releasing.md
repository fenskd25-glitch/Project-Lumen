# Releasing

Only files listed as PASS in `release-manifest.json` may be packaged. The manifest itself is included as a special release-control file. Any extra file, changed digest, blocked filename, unapproved binary, private metadata, or reserved identity marker stops packaging.

The audit policy containing locally reserved names and approved Git identities must remain outside the public tree. Its absence stops the audit. Do not place a previous identity, identity mapping, private email, or fingerprint in public policy files.

```powershell
$env:LUMEN_PRIVATE_POLICY = '<local-policy-file>'
pwsh -NoProfile -File tools/package.ps1 -OutputPath '<output-archive>'
```

Environment files, credentials, certificates, private keys, SSH and cloud authentication, runtime state, interaction records, databases, and unreviewed archives are excluded. An environment example is eligible only when explicitly allowlisted and every value is a fictional placeholder.

The script lists and extracts every resulting entry into a temporary verification directory, audits the extracted contents again, and removes that temporary directory. Archive timestamps are normalized for reproducibility; source commit dates are not rewritten.

Public Git metadata needs separate approval. Do not copy an existing Git directory or import old refs as part of packaging. A future initial commit must use an explicitly approved public author and committer identity. No commit or upload is performed by these scripts.
