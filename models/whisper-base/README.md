# Whisper base (speech-to-text of the dictation)

OpenAI Whisper *base* (multilingual), MIT licence (`LICENSE.txt`), converted to ONNX and quantised to
int8 by `onnx-community/whisper-base` (Hugging Face): `onnx/encoder_model_quantized.onnx` and
`onnx/decoder_model_merged_quantized.onnx`, with the tokenizer and configuration files.

Read by `js/voice-whisper-worker.js`, in the browser. Kept here, in GeneTree, so that the dictation
fetches nothing from another site (hospital networks often block Hugging Face, and the page's
Content-Security-Policy only allows GeneTree itself). Each file must stay under GitHub's 100 MB.
