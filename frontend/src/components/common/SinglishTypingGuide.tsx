import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import MenuBookOutlinedIcon from "@mui/icons-material/MenuBookOutlined";

const vowels = [["අ","a"],["ආ","aa"],["ඇ","ae"],["ඈ","aee"],["ඉ","i"],["ඊ","ii"],["උ","u"],["ඌ","uu"],["එ","e"],["ඒ","ee"],["ඔ","o"],["ඕ","oo"]];
const consonants = [["ක","k"],["ග","g"],["ච","ch"],["ජ","j"],["ට / ත","t"],["ත / ථ","th"],["ඩ / ද","d"],["ද / ධ","dh"],["න / ණ","n"],["ප","p"],["බ","b"],["ම","m"],["ය","y"],["ර","r"],["ල / ළ","l"],["ව","w / v"],["ශ / ෂ","sh"],["ස","s"],["හ","h"],["ෆ","f"],["ඛ","kh"],["ඝ","gh"],["භ","bh"],["ඵ","ph"]];
const family = [["ස","sa"],["සා","saa"],["සැ","sae"],["සෑ","saee"],["සි","si"],["සී","sii"],["සු","su"],["සූ","suu"],["සෙ","se"],["සේ","see"],["සො","so"],["සෝ","soo"],["ස්","s"]];
const special = [["ඹ / ම්බ","mba"],["ඳ / ණ්ඩ","nda"],["ඟ / ංග","nga"],["ඤ / ඤ්ඤ","nya"],["ච්ච","chcha"],["ක්‍ර","kra"],["ප්‍ර","pra"],["ට්‍ර / ත්‍ර","tra"],["ද්‍ය","dya"],["ව්‍ය","wya"]];
const examples = [["සමන්","saman"],["සැමන්","saeman"],["කුරුඳු","kurundu"],["ඇස්ට්‍රා","estra"],["ප්‍රියන්ත","priyantha"],["බණ්ඩාර","bandaara"],["මෑකරල්","maeekaral"],["කොළඹ","kolamba"],["සීනි","siini"]];

function ReferenceGrid({ entries, columns }: { entries: string[][]; columns: number }) {
  return <Box sx={{display:"grid",gridTemplateColumns:{xs:"repeat(3,minmax(0,1fr))",sm:`repeat(${columns},minmax(0,1fr))`},gap:.6}}>
    {entries.map(([letter,roman])=><Box key={letter+roman} sx={{textAlign:"center",borderRadius:1,bgcolor:"action.hover",px:.5,py:.55,minWidth:0}}>
      <Typography sx={{fontSize:16,fontWeight:650,lineHeight:1.5,overflowWrap:"anywhere"}}>{letter}</Typography>
      <Typography sx={{fontSize:12,fontFamily:"monospace",color:"text.secondary",overflowWrap:"anywhere"}}>{roman}</Typography>
    </Box>)}
  </Box>;
}
function SectionTitle({children}:{children:string}) {
  return <Typography sx={{fontWeight:750,fontSize:14,mb:.8}}>{children}</Typography>;
}
export default function SinglishTypingGuide({open,onClose}:{open:boolean;onClose:()=>void}) {
  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" aria-labelledby="singlish-guide-title" slotProps={{paper:{sx:{borderRadius:2,maxHeight:"calc(100dvh - 32px)",m:2,width:"calc(100% - 32px)"}}}}>
    <DialogTitle id="singlish-guide-title" sx={{display:"flex",alignItems:"center",gap:1.2,py:1.2,bgcolor:"action.hover"}}>
      <MenuBookOutlinedIcon fontSize="small"/>
      <Box sx={{flex:1,minWidth:0}}><Typography component="span" sx={{fontWeight:750,fontSize:18}}>සිංහල ටයිප් කිරීමේ මාර්ගෝපදේශය</Typography><Typography variant="caption" sx={{display:"block"}} color="text.secondary">Singlish Typing Guide</Typography></Box>
      <IconButton size="small" aria-label="Close typing guide" onClick={onClose}><CloseIcon/></IconButton>
    </DialogTitle>
    <DialogContent dividers sx={{p:{xs:1.5,md:2},scrollbarWidth:"none","&::-webkit-scrollbar":{display:"none"}}}>
      <Typography variant="body2" sx={{mb:1.5}}>ඉංග්‍රීසි අකුරු භාවිතයෙන් සිංහල වචන ටයිප් කර නිවැරදි යෝජනාව තෝරන්න. Type by pronunciation and select the correct spelling.</Typography>
      <Box sx={{display:"grid",gridTemplateColumns:{xs:"1fr",md:"minmax(0,1fr) minmax(0,1fr)"},gap:2,alignItems:"start"}}>
        <Box sx={{display:"grid",gap:1.5}}>
          <Box><SectionTitle>01. ස්වර අක්ෂර · Vowels</SectionTitle><ReferenceGrid entries={vowels} columns={6}/></Box>
          <Box><SectionTitle>02. ව්‍යංජන අක්ෂර · Consonants</SectionTitle><ReferenceGrid entries={consonants} columns={6}/></Box>
        </Box>
        <Box sx={{display:"grid",gap:1.5}}>
          <Box><SectionTitle>03. පිල්ලම් යෙදීම · Combining letters</SectionTitle><Typography variant="caption" sx={{display:"block",mb:.8}}>Use the same vowel patterns with any consonant.</Typography><ReferenceGrid entries={family} columns={7}/><Typography variant="body2" sx={{mt:.8,textAlign:"center",fontWeight:650}}>s + ae = සැ　 ·　 k + ae = කැ　 ·　 m + ae = මැ</Typography></Box>
          <Box><SectionTitle>04. විශේෂ අක්ෂර · Special combinations</SectionTitle><ReferenceGrid entries={special} columns={5}/></Box>
        </Box>
        <Box sx={{gridColumn:"1 / -1"}}><SectionTitle>05. උදාහරණ · Common examples</SectionTitle><ReferenceGrid entries={examples} columns={9}/></Box>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{display:"block",mt:1.5}}>Use double vowels for long sounds. Some inputs have multiple possible spellings (e.g. se → සැ / සෙ). Select the correct suggestion. Examples are a reference, not guaranteed first-ranked results.</Typography>
    </DialogContent>
    <DialogActions sx={{px:2,py:1}}><Typography variant="caption" color="text.secondary" sx={{mr:"auto"}}>Singlish · V4.5</Typography><Button onClick={onClose} variant="contained" size="small">වසන්න · Close</Button></DialogActions>
  </Dialog>;
}
