import {textField,tags,range,buttons,cascade,transfer,repeat,treeChoice} from './fields.js';
import {editor} from './editors.js';
import {fileList} from './files.js';
import {actions,feedback,description} from './actions.js';
import {images,waveform,timeline} from './media.js';
import {plot} from './plots.js';
import {searchSelect,rangeSlider} from '../advanced/choices.js';
import {fileExplorer} from '../advanced/browser.js';

export const widgets={
    autocomplete:textField,searchSelect,mask:textField,unit:textField,
    tags,richText:editor,codeEditor:editor,cascade,transfer,segmented:buttons,rating:buttons,
    numberRange:range,dateRange:range,timeRange:range,rangeSlider,
    repeat,keyValue:repeat,description,fileList,dropzone:fileList,fileExplorer,
    treeView:treeChoice,treeSelect:treeChoice,
    menu:actions,splitButton:actions,buttonGroup:actions,contextMenu:actions,breadcrumb:actions,
    loading:feedback,skeleton:feedback,badge:feedback,notification:feedback,empty:feedback,tooltip:feedback,popover:feedback,
    imageViewer:images,imageCompare:images,imageCrop:images,gallery:images,waveform,timeline,
    lineChart:plot,barChart:plot,pieChart:plot,scatterChart:plot
};
