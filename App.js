import React,{useState,useEffect,useRef} from "react";
import {View,Text,TextInput,ScrollView,TouchableOpacity,Alert,StyleSheet,StatusBar} from "react-native";
import {ref,set,update,onValue,runTransaction} from "firebase/database";
import {getAuth,onAuthStateChanged,signInAnonymously} from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {database} from "./firebase";

const auth=getAuth(database.app);
const ROOT="healthCenterDemo";
const CACHE="TENTA_HEALTH_CENTER_CACHE_V1";
const QUEUE="TENTA_HEALTH_CENTER_QUEUE_V1";

const DEPTS={
"Card Room":["New Patient","Follow-up","Appointment","Referral","Medical Records"],
"OPD":["General OPD","Pediatrics","MCH","NCD","TB","ART"],
"Laboratory":["Hematology","Clinical Chemistry","Serology","Parasitology","Microbiology"],
"Pharmacy":["Dispensing","Drug Store"],
"Nursing":["Vital Signs","Injection","Dressing","Follow-up"],
"Maternal Health":["ANC","PNC","Family Planning"],
"Child Health":["Pediatrics","Immunization","Nutrition"],
"Emergency":["Triage","Treatment","Observation"],
"Radiology":["Ultrasound","X-Ray","ECG"],
"TB Clinic":["Diagnosis","DOT","Follow-up"],
"ART Clinic":["Testing","Treatment","Counseling"],
"Nutrition":["Assessment","Counseling"],
"Health Insurance":["Registration","Verification"],
"Cashier":["Cash Payment","Insurance","Receipt","Daily Report"],
"Social Work":["Patient Support","Referral"],
"HMIS":["Daily Report","Monthly Report"],
"Finance":["Income","Expense"],
"Property":["Store","Equipment","Drugs"],
"Maintenance":["Equipment","General Maintenance"],
"Ambulance":["Referral"],
"Management":["Reports","Planning","Decisions"]
};

const LAB={
"Hematology":["CBC","WBC","RBC","HGB","HCT","MCV","MCH","MCHC","Platelet","ESR","Blood Film"],
"Clinical Chemistry":["FBS","RBS","Urea","Creatinine","ALT","AST","ALP","Total Bilirubin","Direct Bilirubin","Total Protein","Cholesterol","Triglycerides"],
"Serology":["HIV","HBsAg","HCV","RPR","VDRL","CRP","RF","Widal"],
"Parasitology":["Stool Examination","Urine Examination","Wet Mount","Malaria Blood Film"],
"Microbiology":["Gram Stain","AFB","KOH"],
"Other":["Pregnancy Test","GeneXpert","Viral Load"]
};

const SERVICES={
"Pharmacy":["Paracetamol","Amoxicillin","Ceftriaxone","Metronidazole","Omeprazole","ORS","Normal Saline","Insulin","Enalapril","Amlodipine"],
"Nursing":["Vital Signs","Medication Administration","IV Fluid","Wound Care","Injection"],
"Radiology":["Ultrasound","X-Ray","ECG"],
"Emergency":["Triage","Treatment","Observation","Referral"],
"Maternal Health":["ANC","PNC","Family Planning"],
"Child Health":["Assessment","Immunization","Nutrition"],
"TB Clinic":["Assessment","DOT","Follow-up"],
"ART Clinic":["ART Follow-up","Viral Load","Counseling"],
"Nutrition":["Assessment","Counseling"]
};

const TARGETS=[
"Laboratory","Pharmacy","Nursing","Radiology",
"Emergency","Maternal Health","Child Health",
"TB Clinic","ART Clinic","Nutrition"
];

const WORK={
"Pharmacy":["Quantity dispensed","Stock balance","Counseling"],
"Nursing":["Blood pressure","Pulse","Temperature","Respiratory rate","SpO2"],
"Radiology":["Findings","Impression"],
"Emergency":["Triage category","Vital signs","Treatment","Disposition"],
"Maternal Health":["Blood pressure","Gestational age","Follow-up"],
"Child Health":["Weight","Temperature","Assessment"],
"TB Clinic":["Assessment","Treatment status"],
"ART Clinic":["Assessment","Treatment status"],
"Nutrition":["Weight","MUAC","Nutrition plan"]
};

const id=()=>Date.now()+"_"+Math.random().toString(36).slice(2,10);
const key=v=>encodeURIComponent(String(v).trim().toLowerCase()).replace(/\./g,"%2E");
const now=()=>new Date().toLocaleString();
const array=v=>v?Object.values(v):[];
const empty=()=>({patients:{},orders:{},records:{},prices:{}});

export default function App(){

const [dept,setDept]=useState("");
const [team,setTeam]=useState("");
const [target,setTarget]=useState("Laboratory");

const [patients,setPatients]=useState([]);
const [orders,setOrders]=useState([]);
const [records,setRecords]=useState([]);
const [prices,setPrices]=useState({});

const [search,setSearch]=useState("");
const [code,setCode]=useState("");
const [name,setName]=useState("");
const [age,setAge]=useState("");
const [sex,setSex]=useState("");
const [phone,setPhone]=useState("");

const [doctor,setDoctor]=useState("");
const [diagnosis,setDiagnosis]=useState("");
const [notes,setNotes]=useState("");
const [professional,setProfessional]=useState("");

const [selected,setSelected]=useState([]);
const [custom,setCustom]=useState("");
const [results,setResults]=useState({});
const [workers,setWorkers]=useState({});
const [payments,setPayments]=useState({});
const [insurance,setInsurance]=useState({});

const [priceName,setPriceName]=useState("");
const [price,setPrice]=useState("");

const [online,setOnline]=useState(false);
const [loading,setLoading]=useState(true);
const [busy,setBusy]=useState(false);
const [pending,setPending]=useState(0);
const [error,setError]=useState("");

const cache=useRef(empty());
const queue=useRef([]);
const ready=useRef(false);
const connected=useRef(false);
const syncing=useRef(false);
const lock=useRef(Promise.resolve());

const locked=fn=>{
const next=lock.current.then(fn,fn);
lock.current=next.catch(()=>{});
return next;
};

const apply=(base,op)=>{
const [group,k]=op.path.split("/");
const copy={
...base,
[group]:{...(base[group]||{})}
};
copy[group][k]=op.mode==="patch"
?{...(copy[group][k]||{}),...op.data}
:op.data;
return copy;
};

const renderData=()=>{
const data=queue.current.reduce(apply,cache.current);
setPatients(array(data.patients));
setOrders(array(data.orders));
setRecords(array(data.records));
setPrices(data.prices||{});
setPending(queue.current.filter(x=>!x.blocked).length);
};

const sync=async()=>{
if(!ready.current||!connected.current||
!auth.currentUser||syncing.current)return;

syncing.current=true;

try{

while(connected.current){

const blocked=queue.current.filter(x=>x.blocked);

const op=queue.current.find(x=>{
if(x.blocked)return false;
if(!x.data.patientCode)return true;

return !blocked.some(b=>
b.data.code&&
String(b.data.code).toLowerCase()===
String(x.data.patientCode).toLowerCase()
);
});

if(!op)break;

if(op.mode==="register"){

const result=await runTransaction(
ref(database,ROOT+"/"+op.path),
current=>current===null?op.data:undefined
);

if(!result.committed){

await locked(async()=>{
const next=queue.current.map(x=>
x.id===op.id?{...x,blocked:true}:x
);

await AsyncStorage.setItem(
QUEUE,JSON.stringify(next)
);

queue.current=next;

const server=result.snapshot.val();

if(server){
const k=op.path.split("/")[1];
cache.current={
...cache.current,
patients:{
...cache.current.patients,
[k]:server
}
};

await AsyncStorage.setItem(
CACHE,JSON.stringify(cache.current)
);
}

renderData();
});

setError("የታካሚ ኮድ ተደግሟል፦ "+op.data.code);
continue;

}

}else if(op.mode==="patch"){

await update(
ref(database,ROOT+"/"+op.path),
op.data
);

}else{

await set(
ref(database,ROOT+"/"+op.path),
op.data
);

}

await locked(async()=>{
const next=queue.current.filter(x=>x.id!==op.id);
await AsyncStorage.setItem(QUEUE,JSON.stringify(next));
queue.current=next;
renderData();
});

}

}catch(e){

setError(e.message);

}finally{

syncing.current=false;

}

};

useEffect(()=>{

let active=true;
let listeners=[];

const fail=e=>{
if(active){
setError(e.message);
setLoading(false);
}
};

const listen=group=>onValue(
ref(database,ROOT+"/"+group),
snapshot=>{
if(!active)return;

locked(async()=>{
const next={
...cache.current,
[group]:snapshot.val()||{}
};

await AsyncStorage.setItem(
CACHE,JSON.stringify(next)
);

cache.current=next;
renderData();
setLoading(false);
}).catch(fail);

},
fail
);

const start=async()=>{

try{

const [saved,queued]=await Promise.all([
AsyncStorage.getItem(CACHE),
AsyncStorage.getItem(QUEUE)
]);

if(!active)return;

if(saved)cache.current=JSON.parse(saved);
if(queued)queue.current=JSON.parse(queued);

ready.current=true;
renderData();
setLoading(false);
sync();

}catch(e){

fail(e);

}

};

start();

const stopConnection=onValue(
ref(database,".info/connected"),
snapshot=>{
const value=snapshot.val()===true;
connected.current=value;
if(active)setOnline(value);
if(value)sync();
},
fail
);

const stopAuth=onAuthStateChanged(
auth,
async user=>{

listeners.forEach(stop=>stop());
listeners=[];

if(!active)return;

if(!user){

try{
await signInAnonymously(auth);
}catch(e){
fail(e);
}

return;
}

listeners=[
"patients","orders","records","prices"
].map(listen);

sync();

},
fail
);

return()=>{
active=false;
connected.current=false;
stopConnection();
stopAuth();
listeners.forEach(stop=>stop());
};

},[]);

const save=async(path,data,mode="set")=>{

if(!ready.current){
Alert.alert(
"ማስጠንቀቂያ",
"ማስቀመጫ ገና አልተዘጋጀም።"
);
return false;
}

try{

setBusy(true);

const op={
id:id(),
path,
data,
mode
};

await locked(async()=>{

const next=[...queue.current,op];

await AsyncStorage.setItem(
QUEUE,JSON.stringify(next)
);

queue.current=next;
renderData();

});

sync();
return true;

}catch(e){

Alert.alert("ስህተት",e.message);
return false;

}finally{

setBusy(false);

}

};

const patient=patients.find(p=>
String(p.code).toLowerCase()===
search.trim().toLowerCase()
);

const patientOrders=orders.filter(o=>
patient&&
String(o.patientCode).toLowerCase()===
String(patient.code).toLowerCase()
).sort((a,b)=>b.createdAt-a.createdAt);

const clear=()=>{
setDoctor("");
setDiagnosis("");
setNotes("");
setProfessional("");
setSelected([]);
setCustom("");
};

const register=async()=>{

if(!code.trim()||!name.trim()){

Alert.alert(
"ማስጠንቀቂያ",
"ኮድና ስም ያስገቡ።"
);

return;
}

if(patients.some(p=>
String(p.code).toLowerCase()===
code.trim().toLowerCase()
)){

Alert.alert(
"ማስጠንቀቂያ",
"ኮዱ ቀድሞ ተመዝግቧል።"
);

return;
}

const k=key(code);

const data={
id:k,
code:code.trim(),
name:name.trim(),
age:age.trim(),
sex:sex.trim(),
phone:phone.trim(),
date:now(),
createdAt:Date.now()
};

if(await save("patients/"+k,data,"register")){

setSearch(code.trim());
setCode("");
setName("");
setAge("");
setSex("");
setPhone("");

Alert.alert(
"ተሳክቷል",
"ታካሚው በስርዓቱ ተመዝግቧል።"
);

}

};

const sendOrder=async()=>{

if(!patient||
!doctor.trim()||
!selected.length){

Alert.alert(
"ማስጠንቀቂያ",
"ታካሚ፣ የሐኪም ስምና አገልግሎት ያስፈልጋሉ።"
);

return;

}

const k=id();

const data={
id:k,
patientCode:patient.code,
patientName:patient.name,
source:dept,
destination:target,
items:[...selected],
doctor,
diagnosis,
instruction:notes,
status:"Ordered",
payment:null,
results:{},
date:now(),
createdAt:Date.now()
};

if(await save("orders/"+k,data)){

clear();

Alert.alert(
"ተሳክቷል",
target+" ትዕዛዝ ተቀምጧል።"
);

}

};

const saveRecord=async()=>{

if(!patient||!notes.trim()){

Alert.alert(
"ማስጠንቀቂያ",
"ታካሚና መረጃ ያስገቡ።"
);

return;

}

const k=id();

if(await save("records/"+k,{

id:k,
patientCode:patient.code,
patientName:patient.name,
department:dept,
team,
diagnosis,
notes,
professional,
date:now(),
createdAt:Date.now()

})){

clear();

Alert.alert(
"ተሳክቷል",
"መዝገቡ ተቀምጧል።"
);

}

};

const saveResult=async order=>{

const values=results[order.id]||{};

if(
!String(workers[order.id]||"").trim()||
(order.items||[]).some(item=>
!String(values[item]||"").trim()
)
){

Alert.alert(
"ማስጠንቀቂያ",
"የባለሙያ ስምና ውጤቶችን ያስገቡ።"
);

return;

}

if(await save("orders/"+order.id,{

status:"Completed",
results:values,
professional:workers[order.id],
resultDate:now(),
completedAt:Date.now()

},"patch")){

Alert.alert(
"ተሳክቷል",
"ውጤቱ ተቀምጧል።"
);

}

};

const cancel=order=>{

Alert.alert(
"ትዕዛዝ ሰርዝ",
"እርግጠኛ ነዎት?",
[
{text:"አይ"},
{
text:"አዎ",
onPress:()=>save(
"orders/"+order.id,
{
status:"Cancelled",
cancelledAt:Date.now()
},
"patch"
)
}
]
);

};

const toggle=item=>setSelected(old=>
old.includes(item)
?old.filter(x=>x!==item)
:[...old,item]
);

const button=(title,action,secondary=false)=>(
<TouchableOpacity
disabled={busy}
onPress={action}
style={[
s.button,
secondary&&s.secondary
]}
>
<Text style={[
s.buttonText,
secondary&&s.secondaryText
]}>
{title}
</Text>
</TouchableOpacity>
);

const input=(value,setter,placeholder,
keyboard="default",multi=false)=>(
<TextInput
style={[s.input,multi&&s.multi]}
value={String(value??"")}
onChangeText={setter}
placeholder={placeholder}
placeholderTextColor="#777"
keyboardType={keyboard}
multiline={multi}
/>
);

const card=(title,children)=>(
<View style={s.card}>
<Text style={s.cardTitle}>{title}</Text>
{children}
</View>
);

const line=(label,value)=>(
<Text style={s.info}>
{label}: {value??"—"}
</Text>
);

const check=(item,active,action)=>(
<TouchableOpacity
style={s.check}
onPress={action}
>
<Text style={s.checkText}>
{active?"☑":"☐"} {item}
</Text>
</TouchableOpacity>
);

const patientSearch=()=>(
<View>

{input(
search,
setSearch,
"የታካሚ ካርድ ቁጥር"
)}

{patient?card("የታካሚ መረጃ",(
<View>

{line("ኮድ",patient.code)}
{line("ስም",patient.name)}
{line("ዕድሜ",patient.age)}
{line("ፆታ",patient.sex)}
{line("ስልክ",patient.phone)}

</View>
)):(
<Text style={s.warning}>
የታካሚ ኮድ ያስገቡ።
</Text>
)}

</View>
);

const resultView=()=>patientOrders
.filter(o=>o.status==="Completed")
.map(o=>(
<View key={o.id}>

{card(o.destination+" ውጤት",(
<View>

{Object.entries(o.results||{}).map(([k,v])=>(
<View key={k}>
{line(k,v)}
</View>
))}

{line("ባለሙያ",o.professional)}
{line("ቀን",o.resultDate)}

</View>
))}

</View>
));

const work=()=>(
<View>

{patientSearch()}

{patient&&patientOrders
.filter(o=>
o.destination===dept&&
o.status!=="Cancelled"
)
.map(o=>(

<View key={o.id}>

{card(
o.destination+" - "+o.status,
(
<View>

{line("ትዕዛዝ",o.id)}
{line("ታካሚ",o.patientName)}
{line("ሐኪም",o.doctor)}
{line("Diagnosis",o.diagnosis)}
{line("ማስታወሻ",o.instruction)}
{line(
"አገልግሎት",
(o.items||[]).join(", ")
)}

{o.status==="Completed"?(
<View>

{Object.entries(o.results||{}).map(([k,v])=>(
<View key={k}>
{line(k,v)}
</View>
))}

{line("ባለሙያ",o.professional)}

</View>
):(
<View>

{dept==="Laboratory"&&
[
"Sample type",
"Sample number",
"Sample condition"
].map(f=>(

<View key={f}>

{input(
(results[o.id]||{})[f]||"",
v=>setResults(old=>({
...old,
[o.id]:{
...(old[o.id]||{}),
[f]:v
}
})),
f
)}

</View>
))}

{[
...new Set([
...(WORK[dept]||[]),
...(o.items||[])
])
].map(f=>(

<View key={f}>

{input(
(results[o.id]||{})[f]||"",
v=>setResults(old=>({
...old,
[o.id]:{
...(old[o.id]||{}),
[f]:v
}
})),
f
)}

</View>
))}

{input(
workers[o.id]||"",
v=>setWorkers(old=>({
...old,
[o.id]:v
})),
"የባለሙያ ስም"
)}

{button(
"ውጤት አስቀምጥ",
()=>saveResult(o)
)}

{button(
"ትዕዛዝ ሰርዝ",
()=>cancel(o),
true
)}

</View>
)}

</View>
)
)}

</View>
))}

</View>
);

return(

<View style={s.container}>

<StatusBar backgroundColor="#0756A8"/>

<View style={s.header}>

<Text style={s.headerTitle}>
TENTA HEALTH CENTER
</Text>

<Text style={s.headerSub}>
DIGITAL HEALTH CENTER SYSTEM
</Text>

</View>

<ScrollView
contentContainerStyle={s.content}
keyboardShouldPersistTaps="handled"
>

{loading&&(
<Text>
መረጃ በመጫን ላይ...
</Text>
)}

<Text style={s.info}>
{online
?"Firebase: Connected"
:"Firebase: Offline"}
</Text>

{pending>0&&(
<Text style={s.warning}>
ለመላክ የሚጠብቁ፦ {pending}
</Text>
)}

{!!error&&(
<Text style={s.warning}>
{error}
</Text>
)}

{!dept?(

<View>

<Text style={s.title}>
የጤና ጣቢያ ክፍሎች
</Text>

{Object.keys(DEPTS).map(d=>(
<View key={d}>

{button(d,()=>{

clear();
setDept(d);
setSearch("");

})}

</View>
))}

</View>

):(

<View>

{button(
"← ዋና ምናሌ",
()=>{

clear();
setDept("");
setTeam("");
setSearch("");

},
true
)}

<Text style={s.title}>
{dept}
</Text>

{!team?(

<View>

{DEPTS[dept].map(t=>(
<View key={t}>

{button(t,()=>{

clear();
setTeam(t);
setSearch("");

})}

</View>
))}

</View>

):(

<View>

{button(
"← Case Teams",
()=>{

clear();
setTeam("");

},
true
)}

<Text style={s.title}>
{team}
</Text>

{dept==="Card Room"&&(

<View>

{team==="New Patient"&&
card("ታካሚ ምዝገባ",(
<View>

{input(code,setCode,"የታካሚ ኮድ")}
{input(name,setName,"ሙሉ ስም")}
{input(age,setAge,"ዕድሜ","numeric")}
{input(sex,setSex,"ፆታ")}
{input(phone,setPhone,"ስልክ","phone-pad")}

{button("መዝግብ",register)}

</View>
))}

{patientSearch()}

{card("የተመዘገቡ ታካሚዎች",(
<View>

{patients.map(p=>(

<TouchableOpacity
key={p.id}
onPress={()=>setSearch(p.code)}
style={s.row}
>

<Text style={s.info}>
{p.code} - {p.name}
</Text>

</TouchableOpacity>

))}

</View>
))}

</View>
)}

{dept==="OPD"&&(

<View>

{patientSearch()}

{patient&&(

<View>

{card("የሐኪም ምርመራ",(
<View>

{input(
doctor,
setDoctor,
"የሐኪም ስም"
)}

{input(
diagnosis,
setDiagnosis,
"Diagnosis",
"default",
true
)}

{input(
notes,
setNotes,
"History / Examination / Treatment",
"default",
true
)}

{button(
"ምርመራ አስቀምጥ",
saveRecord
)}

</View>
))}

{card("የሐኪም ትዕዛዝ",(
<View>

{TARGETS.map(d=>(
<View key={d}>

{check(
d,
target===d,
()=>{

setTarget(d);
setSelected([]);
setCustom("");

}
)}

</View>
))}

{target==="Laboratory"

?Object.entries(LAB).map(
([group,tests])=>(
<View key={group}>

<Text style={s.group}>
{group}
</Text>

{tests.map(test=>(
<View key={test}>

{check(
test,
selected.includes(test),
()=>toggle(test)
)}

</View>
))}

</View>
)
)

:(SERVICES[target]||[]).map(item=>(
<View key={item}>

{check(
item,
selected.includes(item),
()=>toggle(item)
)}

</View>
))

}

{input(
custom,
setCustom,
"ሌላ አገልግሎት"
)}

{button("ጨምር",()=>{

if(
custom.trim()&&
!selected.includes(custom.trim())
){

setSelected(old=>[
...old,
custom.trim()
]);

}

setCustom("");

},true)}

<Text style={s.info}>
{selected.join(", ")}
</Text>

{button(
"ትዕዛዝ ላክ",
sendOrder
)}

</View>
))}

{resultView()}

</View>

)}

</View>
)}

{TARGETS.includes(dept)&&work()}

{dept==="Cashier"&&(

<View>

{patientSearch()}

{patient&&patientOrders.map(o=>(

<View key={o.id}>

{card(o.destination+" ክፍያ",(
<View>

{(o.items||[]).map(item=>(

<View key={item}>

{line(
item,
prices[key(item)]===undefined
?"ዋጋ አልተገባም"
:prices[key(item)]+" ብር"
)}

</View>

))}

{line("ክፍያ",o.payment)}

{!o.payment&&
o.status!=="Cancelled"&&(

<View>

{input(
payments[o.id]||"",
v=>setPayments(old=>({
...old,
[o.id]:v
})),
"የተከፈለ ገንዘብ",
"numeric"
)}

{check(
"የጤና መድን",
!!insurance[o.id],
()=>setInsurance(old=>({
...old,
[o.id]:!old[o.id]
}))
)}

{button(
"ክፍያ መዝግብ",
async()=>{

const amount=Number(payments[o.id]);

if(
!insurance[o.id]&&
(
!Number.isFinite(amount)||
amount<=0
)
){

Alert.alert(
"ማስጠንቀቂያ",
"ትክክለኛ ክፍያ ያስገቡ።"
);

return;

}

if(await save(
"orders/"+o.id,
{

payment:insurance[o.id]
?"Insurance"
:amount,

paymentDate:now(),
paidAt:Date.now()

},
"patch"
)){

Alert.alert(
"ተሳክቷል",
"ክፍያው ተመዝግቧል።"
);

}

}
)}

</View>
)}

</View>
))}

</View>
))}

</View>
)}

{![
"Card Room",
"OPD",
"Cashier"
].includes(dept)&&
!TARGETS.includes(dept)&&(

<View>

{patientSearch()}

{patient&&card(
"የክፍሉ የሥራ መዝገብ",
(
<View>

{input(
professional,
setProfessional,
"የባለሙያ ስም"
)}

{input(
notes,
setNotes,
"የሥራ ዝርዝር",
"default",
true
)}

{button("መዝግብ",saveRecord)}

</View>
)
)}

</View>
)}

{dept==="Management"&&(

<View>

{card("የአገልግሎት ዋጋ",(
<View>

{input(
priceName,
setPriceName,
"የአገልግሎት ስም"
)}

{input(
price,
setPrice,
"ዋጋ",
"numeric"
)}

{button(
"ዋጋ አስቀምጥ",
async()=>{

if(
!priceName.trim()||
price===""||
!Number.isFinite(Number(price))||
Number(price)<0
){

Alert.alert(
"ማስጠንቀቂያ",
"ትክክለኛ ዋጋ ያስገቡ።"
);

return;

}

if(await save(
"prices/"+key(priceName),
Number(price)
)){

setPriceName("");
setPrice("");

Alert.alert(
"ተሳክቷል",
"ዋጋው ተቀምጧል።"
);

}

}
)}

</View>
))}

{card("ሪፖርት",(
<View>

{line("ታካሚዎች",patients.length)}
{line("ትዕዛዞች",orders.length)}

{line(
"ተጠናቀቁ",
orders.filter(
o=>o.status==="Completed"
).length
)}

{line(
"ተሰረዙ",
orders.filter(
o=>o.status==="Cancelled"
).length
)}

{line("መዝገቦች",records.length)}

</View>
))}

{card("ሙሉ የትዕዛዝ ታሪክ",(
<View>

{[...orders]
.sort((a,b)=>b.createdAt-a.createdAt)
.map(o=>(

<View
key={o.id}
style={s.row}
>

{line("ታካሚ",o.patientName)}
{line("ኮድ",o.patientCode)}
{line("ክፍል",o.destination)}

{line(
"አገልግሎት",
(o.items||[]).join(", ")
)}

{line("ሁኔታ",o.status)}
{line("ክፍያ",o.payment)}
{line("ቀን",o.date)}

</View>

))}

</View>
))}

</View>
)}

{patient&&card(
"የታካሚ መዝገቦች",
(
<View>

{records.filter(r=>
r.patientCode===patient.code
).map(r=>(

<View
key={r.id}
style={s.row}
>

{line("ክፍል",r.department)}
{line("Case Team",r.team)}
{line("Diagnosis",r.diagnosis)}
{line("ማስታወሻ",r.notes)}
{line("ቀን",r.date)}

</View>

))}

</View>
)
)}

</View>

)}

</View>

)}

</ScrollView>

</View>

);

}

const s=StyleSheet.create({

container:{
flex:1,
backgroundColor:"#EDF3FA"
},

header:{
backgroundColor:"#0756A8",
padding:18,
alignItems:"center"
},

headerTitle:{
color:"white",
fontSize:22,
fontWeight:"bold"
},

headerSub:{
color:"white",
fontSize:14,
marginTop:5
},

content:{
padding:14,
paddingBottom:50
},

title:{
color:"#0756A8",
fontSize:23,
fontWeight:"bold",
marginVertical:15
},

card:{
backgroundColor:"white",
borderRadius:12,
padding:15,
marginVertical:8,
elevation:2
},

cardTitle:{
color:"#0756A8",
fontSize:18,
fontWeight:"bold",
marginBottom:10
},

input:{
borderWidth:1,
borderColor:"#B8C7D8",
backgroundColor:"white",
borderRadius:8,
padding:12,
marginVertical:5,
color:"#17212B",
fontSize:16
},

multi:{
minHeight:90,
textAlignVertical:"top"
},

button:{
backgroundColor:"#0756A8",
borderRadius:8,
padding:14,
marginVertical:5,
alignItems:"center"
},

buttonText:{
color:"white",
fontSize:16,
fontWeight:"bold"
},

secondary:{
backgroundColor:"white",
borderWidth:1,
borderColor:"#0756A8"
},

secondaryText:{
color:"#0756A8"
},

check:{
backgroundColor:"#EAF2FC",
padding:12,
borderRadius:7,
marginVertical:3
},

checkText:{
color:"#153E68",
fontSize:16
},

group:{
color:"#0756A8",
fontWeight:"bold",
fontSize:18,
marginTop:15
},

info:{
color:"#243746",
fontSize:15,
marginVertical:4
},

warning:{
color:"#A34215",
marginVertical:10
},

row:{
padding:12,
borderBottomWidth:1,
borderColor:"#DCE4ED"
}

});
