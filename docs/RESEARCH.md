# Research notes

- The NAND-to-computer progression is a well-known teaching path (for example the Nand2Tetris course and the game "Turing Complete"). This project uses the idea only: its levels, chip list, instruction set, assembler, text and tests are its own, and nothing was copied from either.
- Browser-only: everything runs client-side, so a static host is enough and there is nothing to store on a server.
- Cost check: the built-in CPU is about 1,200 NAND gates; one tick settles in well under a millisecond, so 1,000 ticks a second is comfortable on a phone.
