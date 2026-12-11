#!/usr/bin/env tsx
import { createProgram } from "./program"

const program = createProgram()

program.parse(process.argv)

if (program.args.length === 0) program.help()
