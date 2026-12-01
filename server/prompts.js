// Guided reflection prompts (FR-17). Educational aids only - NOT psychological diagnoses (NFR-20).
module.exports = {
  disclaimer: 'These questions are learning aids to help you think. They are not a psychological test or diagnosis.',
  prompts: [
    { key: 'overconfidence', stage: 'decision', title: 'Overconfidence', question: 'If you had to bet on being right, how sure would you really be? What could make you wrong?' },
    { key: 'confirmation', stage: 'decision', title: 'Confirmation bias', question: 'Which facts did you look for that agree with you? Which facts might disagree that you have not looked at?' },
    { key: 'missing_evidence', stage: 'decision', title: 'Assumptions & missing evidence', question: 'What are you assuming is true without proof? What information would you want but do not have?' },
    { key: 'hindsight', stage: 'review', title: 'Hindsight bias', question: 'Did you really know this would happen at the time, or does it only seem obvious now?' },
    { key: 'alternative_explanations', stage: 'review', title: 'Alternative explanations', question: 'Could the result be explained by something other than your decision?' },
    { key: 'external_factors', stage: 'review', title: 'External factors', question: 'Which things outside your control (timing, other people, luck) changed the result?' },
  ],
};
