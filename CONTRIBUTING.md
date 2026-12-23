# Helping with SignBridge

## If you are Deaf, or you teach or interpret

You don't need to write code. Open an issue, or email ammar@mycocoon.life, and tell us:

- which sign is wrong, and what it should look like
- where you use it, as signs differ between regions
- what we should teach next

Your word on a sign outranks ours.

## Adding a sign or a language

1. Open an issue first, so we can find signers to check it.
2. Record the hand shape at https://mycocoon.life/signbridge/capture or on your own copy. It saves points on the hand, not video.
3. Add ASL signs to `src/lib/signs/sign-data.ts`, British and Indian ones to `src/lib/signs/bsl-isl.ts`, and lessons to `src/lib/signs/languages.ts`. Two-handed shapes are in `src/lib/signs/two-handed.ts`.
4. In the pull request, say who checked it and how they know the language. A language stays marked `unchecked` until a fluent Deaf signer has checked every sign in it.

Only use recordings and images you made, or whose licence allows it. Tell us the source. Don't post photos or video of other people without their permission.

## Changing code

- `npx tsc --noEmit`, `npm run lint` and `npm run build` should all pass.
- If you touch `src/lib/scoring/`, run `training/check-scoring.ts` as the README explains, and put the result in the pull request. A wrong sign that passes is worse than a right one that doesn't.
- Camera video must stay on the person's device.
- Keep the words on screen short and plain.

Contributions come in under the Apache License 2.0, like the rest of the project. Please be kind, and listen first to the people whose languages these are.
