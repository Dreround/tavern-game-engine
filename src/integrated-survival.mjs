import{spatialPack}from './spatial.mjs';
import{inventoryPack}from './inventory.mjs';
import{equipmentPack}from './equipment.mjs';
import{combatPack}from './combat.mjs';
import{questPack}from './quest.mjs';
export function integratedSurvival(){
 const f=(initial,max=100)=>({initial,min:0,max}),eq=(field,value)=>({field,op:'eq',value}),ge=(field,value)=>({field,op:'gte',value}),add=(field,value)=>({field,op:'add',value}),set=(field,value)=>({field,op:'set',value});
 const base={id:'survival-integrated-v1',fields:{hour:f(0,72),health:f(100),attack:f(10),defense:f(5),energy:f(80),rescued:f(0,1)},actions:[{id:'rest',name:'休息',hours:4,when:[],effects:[add('energy',30)]},{id:'wait',name:'等待',hours:1,when:[],effects:[]},{id:'rescue',name:'救援医生',hours:1,target:'doctor',when:[eq('rescued',0)],effects:[set('rescued',1),{op:'relationAdd',relation:'trust',value:20}]}],events:[{name:'',chance:100,when:[],effects:[add('hour',1),add('energy',-1)]},{id:'encounter',name:'医院遭遇感染者',chance:100,when:[],effects:[{op:'spawn',template:'monster'},{op:'spawn',template:'doctor'}],maxTriggers:1}],templates:{monster:{fields:{hp:f(24),atk:f(12),def:f(2)}},doctor:{fields:{hp:f(70)}}},relations:{trust:f(0)},win:[eq('rescued',1)],lose:[ge('hour',72)]};
 let p=inventoryPack(base,{items:{wood:{name:'木材',weight:2},spear:{name:'长矛',weight:3,bonuses:{attack:10}},medicine:{name:'药品',weight:1}},stores:{player:{capacity:12,initial:{wood:2}}},recipes:[{id:'craft',name:'制作长矛',store:'player',hours:2,inputs:[{item:'wood',qty:2}],outputs:[{item:'spear',qty:1}]}]});
 p=equipmentPack(p,{store:'player',slots:{hand:{items:['spear']}}});
 p=spatialPack(p,{start:'base',locations:[{id:'base',name:'避难所'},{id:'hospital',name:'医院'}],edges:[{from:'base',to:'hospital',hours:2},{from:'hospital',to:'base',hours:2}],actionLocations:{rest:'base',craft:'base'},eventLocations:{encounter:'hospital'},entities:{monster:{start:'hospital'},doctor:{start:'hospital'}}});
 p=combatPack(p,{health:'health',attack:'attack',defense:'defense',enemies:[{template:'monster',health:'hp',attack:'atk',defense:'def',hit:85,loot:{store:'player',items:{medicine:2}}}]});
 p=questPack(p,[{id:'medical',name:'医疗救援',discover:[eq('location',1)],goal:[eq('rescued',1),ge('inv_player_medicine',2)],submitWhen:[eq('location',0)],deadline:24,reward:[]}]);
 p.win=[eq('quest_medical',3)];return p;
}
