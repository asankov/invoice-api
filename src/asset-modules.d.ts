declare module '*.html' {
  const content: string;
  export default content;
}

declare module '*.css' {
  const content: string;
  export default content;
}

// The build script imports this browser entry as text; it is not Worker-side JavaScript.
declare module 'ui-app-source' {
  const content: string;
  export default content;
}
