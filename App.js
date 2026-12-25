import React, { useState, useEffect } from "react";
import {
  View, Text, TextInput, ScrollView,
  TouchableOpacity, Alert, StyleSheet
} from "react-native";

import {
  ref, push, set, update, onValue
} from "firebase/database";

import {
  onAuthStateChanged, signInAnonymously
} from "firebase/auth";

import { database, auth } from "./firebase";

const ROOT = "healthCenter";

const DEPARTMENTS = [
  "Card Room", "OPD", "MCH", "ANC", "PNC",
  "Family Planning", "Laboratory", "Pharmacy",
  "Cashier", "Emergency", "Injection", "Dressing",
  "Nutrition", "TB Clinic", "Management"
];

const TESTS = [
  "CBC", "Hgb", "Blood Group", "Malaria",
  "Urinalysis", "Stool Examination", "Blood Sugar",
  "HIV", "HBsAg", "VDRL", "Creatinine", "Urea"
];

export default function App() {
  const [user, setUser] = useState(null);
  const [department, setDepartment] = useState("");
  const [patients, setPatients] = useState({});
  const [orders, setOrders] = useState({});
  const [results, setResults] = useState({});
  const [screen, setScreen] = useState("home");

  const [name, setName] = useState("");
  const [card, setCard] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("");
  const [search, setSearch] = useState("");

  const [selected, setSelected] = useState(null);
  const [test, setTest] = useState("");
  const [diagnosis, setDiagnosis] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, u => {
      if (u) setUser(u);
      else {
        signInAnonymously(auth).catch(() => {});
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;

    const offPatients = onValue(
      ref(database, ROOT + "/patients"),
      snap => setPatients(snap.val() || {})
    );

    const offOrders = onValue(
      ref(database, ROOT + "/orders"),
      snap => setOrders(snap.val() || {})
    );

    return () => {
      offPatients();
      offOrders();
    };
  }, [user]);

  const savePatient = async () => {
    if (!name.trim() || !card.trim()) {
      Alert.alert("ስህተት", "ስምና የካርድ ቁጥር ያስገቡ");
      return;
    }

    try {
      const patientRef = push(
        ref(database, ROOT + "/patients")
      );

      await set(patientRef, {
        name: name.trim(),
        card: card.trim(),
        age,
        sex,
        createdAt: Date.now(),
        registeredBy: user.uid
      });

      setName("");
      setCard("");
      setAge("");
      setSex("");
      Alert.alert("ተመዝግቧል", "የታካሚው መረጃ ተቀምጧል");
    } catch (error) {
      Alert.alert("ስህተት", error.message);
    }
  };

  const sendOrder = async () => {
    if (!selected || !test) {
      Alert.alert("ስህተት", "ታካሚና ምርመራ ይምረጡ");
      return;
    }

    try {
      const orderRef = push(
        ref(database, ROOT + "/orders")
      );

      await set(orderRef, {
        patientId: selected.id,
        patientName: selected.name,
        card: selected.card,
        from: department,
        target: "Laboratory",
        test,
        diagnosis,
        status: "Pending",
        result: "",
        createdAt: Date.now()
      });

      setTest("");
      setDiagnosis("");
      Alert.alert("ተልኳል", "የላብራቶሪ ትዕዛዝ ተልኳል");
    } catch (error) {
      Alert.alert("ስህተት", error.message);
    }
  };

  const saveResult = async id => {
    if (!results[id]) {
      Alert.alert("ስህተት", "ውጤት ያስገቡ");
      return;
    }

    try {
      await update(
        ref(database, ROOT + "/orders/" + id),
        {
          result: results[id],
          status: "Completed",
          completedAt: Date.now()
        }
      );

      setResults(old => ({ ...old, [id]: "" }));
      Alert.alert("ተቀምጧል", "ውጤቱ ተመልሷል");
    } catch (error) {
      Alert.alert("ስህተት", error.message);
    }
  };

  const button = (title, action) => (
    <TouchableOpacity style={styles.button} onPress={action}>
      <Text style={styles.buttonText}>{title}</Text>
    </TouchableOpacity>
  );

  const input = (placeholder, value, setter) => (
    <TextInput
      style={styles.input}
      placeholder={placeholder}
      value={value}
      onChangeText={setter}
    />
  );

  if (!user) {
    return (
      <View style={styles.center}>
        <Text>እየጫነ ነው...</Text>
      </View>
    );
  }

  if (!department) {
    return (
      <ScrollView style={styles.container}>
        <Text style={styles.title}>
          TENTA HEALTH CENTER
        </Text>

        <Text style={styles.subtitle}>
          DIGITAL SYSTEM
        </Text>

        {DEPARTMENTS.map(d => (
          <View key={d}>
            {button(d, () => {
              setDepartment(d);
              setScreen("home");
            })}
          </View>
        ))}
      </ScrollView>
    );
  }

  const patientList = Object.entries(patients)
    .map(([id, p]) => ({ id, ...p }))
    .filter(p =>
      (p.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (p.card || "").includes(search)
    );

  const orderList = Object.entries(orders)
    .map(([id, o]) => ({ id, ...o }))
    .sort((a, b) => b.createdAt - a.createdAt);

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>{department}</Text>

      {button("ክፍል ቀይር", () => {
        setDepartment("");
        setSelected(null);
      })}

      {button("ዋና ገጽ", () => setScreen("home"))}

      {department === "Card Room" &&
        button("የታካሚ ምዝገባ", () => setScreen("register"))}

      {department !== "Laboratory" &&
        department !== "Management" &&
        button("ታካሚ ፈልግ", () => setScreen("patients"))}

      {department === "Laboratory" &&
        button("የተላኩ ምርመራዎች", () => setScreen("lab"))}

      {department === "Management" &&
        button("የትዕዛዝ ታሪክ", () => setScreen("history"))}

      {department !== "Card Room" &&
        department !== "Laboratory" &&
        department !== "Management" &&
        button("የተመለሱ ውጤቶች", () => setScreen("returned"))}

      {screen === "register" && (
        <View style={styles.card}>
          <Text style={styles.heading}>አዲስ ታካሚ</Text>
          {input("ሙሉ ስም", name, setName)}
          {input("የካርድ ቁጥር", card, setCard)}
          {input("ዕድሜ", age, setAge)}
          {input("ፆታ", sex, setSex)}
          {button("አስቀምጥ", savePatient)}
        </View>
      )}

      {screen === "patients" && (
        <View>
          {input("ስም ወይም ካርድ ቁጥር", search, setSearch)}

          {patientList.map(p => (
            <TouchableOpacity
              key={p.id}
              style={styles.card}
              onPress={() => {
                setSelected(p);
                setScreen("order");
              }}
            >
              <Text style={styles.heading}>{p.name}</Text>
              <Text>ካርድ፡ {p.card}</Text>
              <Text>ዕድሜ፡ {p.age}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {screen === "order" && selected && (
        <View style={styles.card}>
          <Text style={styles.heading}>
            {selected.name}
          </Text>

          {input("Clinical diagnosis", diagnosis, setDiagnosis)}

          <Text style={styles.heading}>
            የላብራቶሪ ምርመራ
          </Text>

          {TESTS.map(t => (
            <TouchableOpacity
              key={t}
              style={[
                styles.test,
                test === t && styles.selected
              ]}
              onPress={() => setTest(t)}
            >
              <Text>{t}</Text>
            </TouchableOpacity>
          ))}

          {button("ምርመራ ላክ", sendOrder)}
        </View>
      )}

      {screen === "lab" &&
        orderList
          .filter(o =>
            o.target === "Laboratory" &&
            o.status === "Pending"
          )
          .map(o => (
            <View style={styles.card} key={o.id}>
              <Text style={styles.heading}>
                {o.patientName}
              </Text>

              <Text>ካርድ፡ {o.card}</Text>
              <Text>ምርመራ፡ {o.test}</Text>
              <Text>የላከው፡ {o.from}</Text>

              {input(
                "የምርመራ ውጤት",
                results[o.id] || "",
                v => setResults(old => ({
                  ...old,
                  [o.id]: v
                }))
              )}

              {button("ውጤት መልስ", () => saveResult(o.id))}
            </View>
          ))}

      {screen === "returned" &&
        orderList
          .filter(o =>
            o.from === department &&
            o.status === "Completed"
          )
          .map(o => (
            <View style={styles.card} key={o.id}>
              <Text style={styles.heading}>
                {o.patientName}
              </Text>
              <Text>ምርመራ፡ {o.test}</Text>
              <Text>ውጤት፡ {o.result}</Text>
            </View>
          ))}

      {screen === "history" &&
        orderList.map(o => (
          <View style={styles.card} key={o.id}>
            <Text style={styles.heading}>
              {o.patientName}
            </Text>
            <Text>ካርድ፡ {o.card}</Text>
            <Text>ከ፡ {o.from}</Text>
            <Text>ወደ፡ {o.target}</Text>
            <Text>ምርመራ፡ {o.test}</Text>
            <Text>ሁኔታ፡ {o.status}</Text>
            <Text>ውጤት፡ {o.result || "ገና አልተመለሰም"}</Text>
          </View>
        ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F2F6FA",
    padding: 14
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center"
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#0756A8",
    textAlign: "center",
    marginVertical: 12
  },
  subtitle: {
    textAlign: "center",
    fontSize: 18,
    marginBottom: 15
  },
  button: {
    backgroundColor: "#0756A8",
    padding: 14,
    borderRadius: 8,
    marginVertical: 5
  },
  buttonText: {
    color: "white",
    textAlign: "center",
    fontSize: 17,
    fontWeight: "bold"
  },
  card: {
    backgroundColor: "white",
    padding: 14,
    borderRadius: 10,
    marginVertical: 6
  },
  heading: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 8
  },
  input: {
    backgroundColor: "#F1F1F1",
    borderWidth: 1,
    borderColor: "#CCCCCC",
    borderRadius: 7,
    padding: 10,
    marginVertical: 5
  },
  test: {
    padding: 12,
    backgroundColor: "#EEEEEE",
    marginVertical: 3,
    borderRadius: 5
  },
  selected: {
    backgroundColor: "#A8D4FF"
  }
});
