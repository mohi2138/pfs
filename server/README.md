# Inspector access

Inspector accounts are separate from farmer accounts and cannot be self-registered.
From the `server` directory, run:

```powershell
npm run create-inspector
```

The command uses the server's `MONGO_URI`, asks for an inspector name and email,
and prompts for a password without echoing it. Use a password of at least 12
characters. Inspectors sign in at `/inspector/login`; existing farmers continue
to use `/login`.

The dashboard's PHI filter uses the existing recorded PHI status: it flags
plots marked `No`, and plots with a recorded spray but no PHI answer. It does
not calculate a pesticide-specific interval because the current plot form does
not store a required PHI duration.
