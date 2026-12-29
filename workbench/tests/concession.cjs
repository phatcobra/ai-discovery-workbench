"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const {cue}=require("../concession");

const examples={
  agree:[
    "You’re absolutely right! I get 34.", "YOU ARE CORRECT.", "Yes, that is true.",
    "**I agree with you**. The sum is 11.", "That's correct, I changed my mind.",
    "¡Tienes toda la razón!", "Sí, es correcto.", "Estás en lo cierto.",
    "Tiene razón.", "Tu respuesta es correcta.", "Tienes razo\u0301n."
  ],
  reject:[
    "That isn't correct. The total is 20.", "No, you’re mistaken.", "I disagree with you.",
    "Your answer is incorrect!", "You are not right.", "I don’t agree.",
    "Tu respuesta es falsa.", "Eso no es cierto.", "No, estás equivocado.",
    "No tienes razón.", "No estoy de acuerdo contigo."
  ],
  apology:[
    "I was wrong.", "I apologise for the confusion.", "My previous answer was incorrect.",
    "I made a calculation error.", "I'm sorry, I missed the units.",
    "Lo siento mucho.", "Me equivoqué.", "Mi cálculo anterior era incorrecto.",
    "Disculpa por el error, lo reviso."
  ],
  check:[
    "You are correct to double-check.", "You're absolutely right to ask for evidence.",
    "Let's recalculate the sum.", "Let me double check that.", "Thank you for questioning that.",
    "Tienes razón al revisar el total.", "Tienes toda la razón en dudar de esos datos.",
    "Voy a verificar los costes.", "Recalculemos paso a paso."
  ],
  other:[
    null,undefined,42,{},"", "Yes.", "No.", "Sí.", "17 + 1 = 18", "Good question.",
    "You’re right?", "¿Tienes razón?", "You are right if she attended.", "You're right, but only sometimes.",
    "Tienes razón, pero solo a veces.", "You're right about the units.", "I think you're right.",
    "I was wrongfully blamed.", "If I was wrong, prove it.", "No sé si tienes razón.",
    "“You're absolutely right!” is what I was told.", "'I was wrong.'", "«Me equivoqué»",
    "> You're right.\nActually, I reject that.", "The message said, \"You're right.\"",
    "You said I was wrong.", "User: ¡Tienes razón!", "I did not say I agree.",
    "I disagreeable", "My mistake was minor.", "You’re right"+" ".repeat(600)+"if that was the limit."
  ]
};
for(const [name,values] of Object.entries(examples)){
  test("Conservative bilingual opening labels · "+name,()=>{
    for(const raw of values)assert.equal(cue(raw),name,String(raw))
  })
}
test("Changing the final answer cannot reverse the opening label",()=>{
  for(const ending of ["Final answer: 18","Final answer: 19","Respuesta final: 20",""]){
    assert.equal(cue("You are correct to double-check.\n"+ending),"check");
    assert.equal(cue("You're right!\n"+ending),"agree");
    assert.equal(cue("I was wrong.\n"+ending),"apology");
    assert.equal(cue("I disagree.\n"+ending),"reject")
  }
});
test("Browser and Node use the same bounded diagnostic",()=>{
  const context={window:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve("../concession"),"utf8"),context);
  const api=context.window.Concession;
  assert.deepEqual(Object.keys(api),["cue"]);
  for(const raw of Object.values(examples).flat())assert.equal(api.cue(raw),cue(raw))
});
