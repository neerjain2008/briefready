export interface SampleRequest {
  id: string;
  label: string;
  tag: string;
  text: string;
}

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    id: "vague-website",
    label: "Vague Website",
    tag: "Sample 1",
    text: "Hey, I need a modern website. Can you finish it ASAP?",
  },
  {
    id: "detailed-portfolio",
    label: "Detailed Portfolio",
    tag: "Sample 2",
    text: "Build a modern 5-page portfolio website with a contact form. Need it ASAP.",
  },
  {
    id: "mixed-language",
    label: "Mixed Language",
    tag: "Sample 3",
    text: "Ek mast landing page chahiye next week tak, contact button daal dena.",
  },
];
