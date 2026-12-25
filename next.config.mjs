export default {
  serverExternalPackages: ["@echogarden/espeak-ng-emscripten"],
  outputFileTracingIncludes: {
    "/api/demo-speech": [
      "./node_modules/@echogarden/espeak-ng-emscripten/espeak-ng.data",
    ],
  },
};
