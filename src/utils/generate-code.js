"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateVerificationCode = void 0;
const generateVerificationCode = (len = 6) => {
    const digits = "0123456789";
    let code = "";
    for (let i = 0; i < len; i++)
        code += digits[Math.floor(Math.random() * digits.length)];
    return code;
};
exports.generateVerificationCode = generateVerificationCode;
