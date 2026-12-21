/*
==================================================
TABLE OF CONTENTS
1.1 IMPORTS SECTION
1.2 EXPORT DEFAULT FUNCTION
    2.1 STATE SECTION
    2.2 FUNCTION SECTION
    2.3 MAIN RENDER SECTION
        3.1 MAIN VIEW COMPONENT
            4.1 PICK DOCUMENT BUTTON
            4.2 DOCUMENT RESULTS (IF ANY)
==================================================
*/
<View style={{ marginTop: 8 }}>
  <Button title="Document Picker" onPress={() => router.push('/demo')} />
</View>

// 1.1 IMPORTS SECTION
import { useState } from 'react';
import { View, Text, Button } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';

// 1.2 EXPORT DEFAULT FUNCTION
export default function DemoScreen() {
  // 2.1 STATE SECTION
  const [document, setDocument] = useState<DocumentPicker.DocumentPickerAsset | null>(null);

  // 2.2 FUNCTION SECTION
  async function pilihDokumen() {
    const result = await DocumentPicker.getDocumentAsync({});
    if (!result.canceled) {
      setDocument(result.assets[0]);
    }
  }

  // 2.3 MAIN RENDER SECTION
  return (
    // 3.1 MAIN VIEW COMPONENT
    <View style={{ flex: 1, padding: 16, gap: 12 }}>
      {/* 4.1 PICK DOCUMENT BUTTON */}
      <Button title="Pilih Dokumen" onPress={pilihDokumen} />

      {/* 4.2 DOCUMENT RESULTS (IF ANY) */}
      {document && (
        <View style={{ gap: 6 }}>
          <Text>Nama File: {document.name}</Text>
          <Text>
            Ukuran: {document.size ? ${document.size} bytes : 'Tidak diketahui'}
          </Text>
          <Text>MIME Type: {document.mimeType ?? 'Tidak diketahui'}</Text>
          <Text>URI: {document.uri}</Text>
        </View>
      )}
    </View>
  );
}

