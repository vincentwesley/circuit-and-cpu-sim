export interface Sample {
  id: string;
  name: string;
  source: string;
}

export const SAMPLES: Sample[] = [
  {
    id: "count",
    name: "Count to 10",
    source: `; Count from 1 to 10 on the output.
.equ n 0          ; RAM[0] keeps the count

        ldi 1
loop:   out           ; show A
        addi 1
        st n
        subi 11       ; A = count - 11
        jz done       ; stop once we reach 11
        ld n
        jmp loop
done:   hlt
`,
  },
  {
    id: "fib",
    name: "Fibonacci",
    source: `; The first 13 Fibonacci numbers (all that fit in a byte).
.equ a 0
.equ b 1
.equ t 2
.equ n 3

        ldi 13
        st n          ; numbers left to show
        ldi 0
        st a
        ldi 1
        st b
loop:   ld b
        out           ; show b
        add a         ; A = b + a
        st t
        ld b
        st a          ; a = old b
        ld t
        st b          ; b = a + b
        ld n
        subi 1
        st n
        jnz loop
        hlt
`,
  },
  {
    id: "mul",
    name: "Multiply 6 × 7",
    source: `; Multiply by adding: 6 × 7 = 6 + 6 + ... (7 times).
.equ x 0
.equ left 1
.equ sum 2

        ldi 6
        st x
        ldi 7
        st left
        ldi 0
        st sum
loop:   ld sum
        add x
        st sum
        ld left
        subi 1
        st left
        jnz loop
        ld sum
        out           ; 42
        hlt
`,
  },
  {
    id: "countdown",
    name: "Countdown",
    source: `; Count down from 5 past zero, using a signed test.
        ldi 5
loop:   out
        subi 1
        jge loop      ; keep going while A >= 0
        out           ; shows 255, which is -1 as a signed byte
        hlt
`,
  },
];
