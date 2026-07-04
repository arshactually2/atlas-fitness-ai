import { useRef, useState } from "react";
import { Audio } from "expo-av";
import { supabase } from "../../lib/supabase";

export function useVoiceRecorder() {
  const recordingRef = useRef<Audio.Recording | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const start = async () => {
    const permission = await Audio.requestPermissionsAsync();
    if (!permission.granted) {
      throw new Error("Microphone permission is required for voice logging.");
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true
    });

    const recordingResult = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
    recordingRef.current = recordingResult.recording;
    setRecording(true);
  };

  const stopAndTranscribe = async () => {
    const current = recordingRef.current;
    if (!current) return "";

    setRecording(false);
    await current.stopAndUnloadAsync();
    const uri = current.getURI();
    recordingRef.current = null;
    if (!uri) throw new Error("No recording file was created.");

    setTranscribing(true);
    try {
      const formData = new FormData();
      formData.append("file", {
        uri,
        name: "voice-log.m4a",
        type: "audio/m4a"
      } as unknown as Blob);

      const { data, error } = await supabase.functions.invoke<{ text: string }>("transcribe-audio", {
        body: formData
      });
      if (error) throw error;
      return data?.text ?? "";
    } finally {
      setTranscribing(false);
    }
  };

  return { recording, transcribing, start, stopAndTranscribe };
}
