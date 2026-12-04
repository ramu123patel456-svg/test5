window.monacoReady = new Promise((resolve,reject) => {
  if (!window.require) { reject(new Error("Monaco loader did not load. Check internet connection.")); return; }
  require.config({ paths:{vs:"https://cdn.jsdelivr.net/npm/monaco-editor@0.54.0/min/vs"} });
  require(["vs/editor/editor.main"], () => {
    window.codeEditor = monaco.editor.create(document.getElementById("editor"), {
      value:"", language:"html", theme:"vs-dark", automaticLayout:true,
      fontSize:14, minimap:{enabled:true}, scrollBeyondLastLine:false,
      tabSize:2, wordWrap:"on", suggestOnTriggerCharacters:true
    });
    resolve(window.codeEditor);
  }, reject);
});
