"use strict";
var CanvasRuntime;
(function (CanvasRuntime) {
    let TextAnchor;
    (function (TextAnchor) {
        TextAnchor[TextAnchor["UPPER_LEFT"] = 0] = "UPPER_LEFT";
        TextAnchor[TextAnchor["UPPER_CENTER"] = 1] = "UPPER_CENTER";
        TextAnchor[TextAnchor["UPPER_RIGHT"] = 2] = "UPPER_RIGHT";
        TextAnchor[TextAnchor["MIDDLE_LEFT"] = 3] = "MIDDLE_LEFT";
        TextAnchor[TextAnchor["MIDDLE_CENTER"] = 4] = "MIDDLE_CENTER";
        TextAnchor[TextAnchor["MIDDLE_RIGHT"] = 5] = "MIDDLE_RIGHT";
        TextAnchor[TextAnchor["LOWER_LEFT"] = 6] = "LOWER_LEFT";
        TextAnchor[TextAnchor["LOWER_CENTER"] = 7] = "LOWER_CENTER";
        TextAnchor[TextAnchor["LOWER_RIGHT"] = 8] = "LOWER_RIGHT";
    })(TextAnchor = CanvasRuntime.TextAnchor || (CanvasRuntime.TextAnchor = {}));
    let ExtentType;
    (function (ExtentType) {
        ExtentType[ExtentType["ABSOLUTE"] = 0] = "ABSOLUTE";
        ExtentType[ExtentType["PERCENT"] = 1] = "PERCENT";
        ExtentType[ExtentType["TO_EDGE"] = 2] = "TO_EDGE";
        ExtentType[ExtentType["ASPECT"] = 3] = "ASPECT";
    })(ExtentType = CanvasRuntime.ExtentType || (CanvasRuntime.ExtentType = {}));
    let FillMethodType;
    (function (FillMethodType) {
        FillMethodType[FillMethodType["NONE"] = -1] = "NONE";
        FillMethodType[FillMethodType["HORIZONTAL"] = 0] = "HORIZONTAL";
        FillMethodType[FillMethodType["VERTICAL"] = 1] = "VERTICAL";
        FillMethodType[FillMethodType["RADIAL_90"] = 2] = "RADIAL_90";
        FillMethodType[FillMethodType["RADIAL_180"] = 3] = "RADIAL_180";
        FillMethodType[FillMethodType["RADIAL_360"] = 4] = "RADIAL_360";
    })(FillMethodType = CanvasRuntime.FillMethodType || (CanvasRuntime.FillMethodType = {}));
    let LayoutType;
    (function (LayoutType) {
        LayoutType[LayoutType["NONE"] = 0] = "NONE";
        LayoutType[LayoutType["GRID"] = 1] = "GRID";
        LayoutType[LayoutType["VERTICAL"] = 2] = "VERTICAL";
        LayoutType[LayoutType["HORIZONTAL"] = 3] = "HORIZONTAL";
    })(LayoutType = CanvasRuntime.LayoutType || (CanvasRuntime.LayoutType = {}));
    let UIInputContentType;
    (function (UIInputContentType) {
        UIInputContentType[UIInputContentType["STANDARD"] = 0] = "STANDARD";
        UIInputContentType[UIInputContentType["INTEGER_NUMBER"] = 1] = "INTEGER_NUMBER";
        UIInputContentType[UIInputContentType["DECIMAL_NUMBER"] = 2] = "DECIMAL_NUMBER";
        UIInputContentType[UIInputContentType["PASSWORD"] = 3] = "PASSWORD";
    })(UIInputContentType = CanvasRuntime.UIInputContentType || (CanvasRuntime.UIInputContentType = {}));
    class CanvasRenderConstants {
        static ANCHOR_PIVOT = {
            [TextAnchor.UPPER_LEFT]: { x: 0, y: 1 },
            [TextAnchor.UPPER_CENTER]: { x: 0.5, y: 1 },
            [TextAnchor.UPPER_RIGHT]: { x: 1, y: 1 },
            [TextAnchor.MIDDLE_LEFT]: { x: 0, y: 0.5 },
            [TextAnchor.MIDDLE_CENTER]: { x: 0.5, y: 0.5 },
            [TextAnchor.MIDDLE_RIGHT]: { x: 1, y: 0.5 },
            [TextAnchor.LOWER_LEFT]: { x: 0, y: 0 },
            [TextAnchor.LOWER_CENTER]: { x: 0.5, y: 0 },
            [TextAnchor.LOWER_RIGHT]: { x: 1, y: 0 }
        };
    }
    CanvasRuntime.CanvasRenderConstants = CanvasRenderConstants;
})(CanvasRuntime || (CanvasRuntime = {}));
var CANVAS_WIDTH = 1080;
var CANVAS_HEIGHT = 2160;
var CanvasRuntime;
(function (CanvasRuntime) {
    class CanvasNodeModel {
        name;
        pos = null;
        legacyPos = null;
        size = null;
        parentAnchor = null;
        anchor = null;
        widthExtend = null;
        heightExtend = null;
        rot = null;
        elem = undefined;
        layout = undefined;
        resolvedLayoutSize = undefined;
        layoutParams = null;
        renderWork;
        constructor(source) {
            if (source instanceof Element) {
                this.name = source.getAttribute('name');
                this.assignCommonFields(source);
                return;
            }
            this.name = source.name;
        }
        assignCommonFields(elem) {
            this.pos = CanvasRuntime.FieldExtractor.vector3(elem, 'pos');
            this.legacyPos = CanvasRuntime.FieldExtractor.vector3(elem, 'legacypos');
            this.size = CanvasRuntime.FieldExtractor.vector3(elem, 'size');
            this.parentAnchor = CanvasRuntime.FieldExtractor.intInRange(elem, 'parentanchor', 0, 8, 'TextAnchor');
            this.anchor = CanvasRuntime.FieldExtractor.intInRange(elem, 'anchor', 0, 8, 'TextAnchor');
            this.widthExtend = CanvasRuntime.FieldExtractor.intInRange(elem, 'widthextend', 0, 3, 'ExtentType');
            this.heightExtend = CanvasRuntime.FieldExtractor.intInRange(elem, 'heightextend', 0, 3, 'ExtentType');
            this.rot = CanvasRuntime.FieldExtractor.number(elem, 'rot');
        }
    }
    CanvasRuntime.CanvasNodeModel = CanvasNodeModel;
    class UIRectNodeClass extends CanvasNodeModel {
        type = 'UIRect';
        color = null;
        borderWidth = null;
        radius = null;
        slicedPicGuid = null;
        slicedBorderLB = null;
        slicedBorderRT = null;
        slicedRectLB = null;
        slicedRectRT = null;
        fillMethod = null;
        fillAmount = null;
        mask = null;
        cellSize = null;
        layoutSpacing = null;
        layoutPadding = null;
        childAlignment = null;
        verticalSpacing = null;
        horizontalSpacing = null;
        childExpandWidth = null;
        childExpandHeight = null;
        shadowColor = null;
        shadewDistance = null;
        outlineColor = null;
        outlineDistance = null;
        static DEFAULT = {
            name: '',
            pos: { x: 0, y: 0, z: 0 },
            legacyPos: { x: 0, y: 0, z: 0 },
            size: { x: 100, y: 100, z: 0 },
            parentAnchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            anchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            widthExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            heightExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            rot: 0,
            color: { r: 255, g: 255, b: 255, a: 255, palette: null },
            borderWidth: 0,
            radius: 0,
            slicedPicGuid: '',
            slicedBorderLB: { x: 0, y: 0, z: 0 },
            slicedBorderRT: { x: 0, y: 0, z: 0 },
            slicedRectLB: { x: 0, y: 0, z: 0 },
            slicedRectRT: { x: 0, y: 0, z: 0 },
            fillMethod: CanvasRuntime.FillMethodType.NONE,
            fillAmount: 1,
            mask: false,
            cellSize: { x: 100, y: 100, z: 0 },
            layoutSpacing: { x: 0, y: 0, z: 0 },
            layoutPadding: { x: 0, y: 0, z: 0 },
            childAlignment: CanvasRuntime.TextAnchor.UPPER_CENTER,
            verticalSpacing: 0,
            horizontalSpacing: 0,
            childExpandWidth: false,
            childExpandHeight: false,
            shadowColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            shadewDistance: { x: 0, y: 0, z: 0 },
            outlineColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            outlineDistance: { x: 0, y: 0, z: 0 }
        };
        constructor(source) {
            super(source);
            FeatureFieldExtractor.extract方框绘制(source, this);
            FeatureFieldExtractor.extract填充(source, this);
            FeatureFieldExtractor.extract遮罩(source, this);
            FeatureFieldExtractor.extract子元素排版(source, this);
            FeatureFieldExtractor.extract通用阴影描边(source, this);
        }
        render() {
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(this, 'elem', `${this.type}.${this.name}.elem`);
            CanvasRuntime.特性一_布局计算_Renderer.getInstance().render(this, UIRectNodeClass.DEFAULT);
            CanvasRuntime.特性二_方框绘制_Renderer.getInstance().render(this, UIRectNodeClass.DEFAULT);
            CanvasRuntime.特性四_遮罩_Renderer.getInstance().render(this, UIRectNodeClass.DEFAULT);
            CanvasRuntime.特性五_子元素排版_Renderer.getInstance().render(this, UIRectNodeClass.DEFAULT);
            CanvasRuntime.特性六_通用阴影描边_Renderer.getInstance().render(this, UIRectNodeClass.DEFAULT);
        }
    }
    CanvasRuntime.UIRectNodeClass = UIRectNodeClass;
    class UIButtonNodeClass extends CanvasNodeModel {
        type = 'UIButton';
        color = null;
        borderWidth = null;
        radius = null;
        slicedPicGuid = null;
        slicedBorderLB = null;
        slicedBorderRT = null;
        slicedRectLB = null;
        slicedRectRT = null;
        shadowColor = null;
        shadewDistance = null;
        outlineColor = null;
        outlineDistance = null;
        buttonText = null;
        clickCBName = null;
        pressCBName = null;
        releaseCBName = null;
        static DEFAULT = {
            name: '',
            pos: { x: 0, y: 0, z: 0 },
            legacyPos: { x: 0, y: 0, z: 0 },
            size: { x: 100, y: 100, z: 0 },
            parentAnchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            anchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            widthExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            heightExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            rot: 0,
            color: { r: 255, g: 255, b: 255, a: 255, palette: null },
            borderWidth: 0,
            radius: 0,
            slicedPicGuid: '',
            slicedBorderLB: { x: 0, y: 0, z: 0 },
            slicedBorderRT: { x: 0, y: 0, z: 0 },
            slicedRectLB: { x: 0, y: 0, z: 0 },
            slicedRectRT: { x: 0, y: 0, z: 0 },
            shadowColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            shadewDistance: { x: 0, y: 0, z: 0 },
            outlineColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            outlineDistance: { x: 0, y: 0, z: 0 },
            buttonText: '',
            clickCBName: '',
            pressCBName: '',
            releaseCBName: ''
        };
        constructor(source) {
            super(source);
            FeatureFieldExtractor.extract方框绘制(source, this);
            FeatureFieldExtractor.extract通用阴影描边(source, this);
            FeatureFieldExtractor.extract按钮特有(source, this);
        }
        render() {
            CanvasRuntime.特性一_布局计算_Renderer.getInstance().render(this, UIButtonNodeClass.DEFAULT);
            CanvasRuntime.特性二_方框绘制_Renderer.getInstance().render(this, UIButtonNodeClass.DEFAULT);
            CanvasRuntime.特性六_通用阴影描边_Renderer.getInstance().render(this, UIButtonNodeClass.DEFAULT);
            CanvasRuntime.特性七_按钮特有_Renderer.getInstance().render(this, UIButtonNodeClass.DEFAULT);
        }
    }
    CanvasRuntime.UIButtonNodeClass = UIButtonNodeClass;
    class UILabelNodeClass extends CanvasNodeModel {
        type = 'UILabel';
        text = null;
        legacyText = null;
        fontSize = null;
        textAlignment = null;
        lineSpacing = null;
        characterSpacing = null;
        fontStyle = null;
        color = null;
        lightFont = null;
        boolBestFit = null;
        outlineColor = null;
        outlineDistance = null;
        outlineWidth = null;
        static DEFAULT = {
            name: '',
            pos: { x: 0, y: 0, z: 0 },
            legacyPos: { x: 0, y: 0, z: 0 },
            size: { x: 100, y: 100, z: 0 },
            parentAnchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            anchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            widthExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            heightExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            rot: 0,
            text: '',
            legacyText: '',
            fontSize: 45,
            textAlignment: CanvasRuntime.TextAnchor.MIDDLE_CENTER,
            lineSpacing: 1,
            characterSpacing: 0,
            fontStyle: 0,
            color: { r: 255, g: 255, b: 255, a: 255, palette: null },
            lightFont: false,
            boolBestFit: true,
            outlineColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            outlineDistance: { x: 0, y: 0, z: 0 },
            outlineWidth: 0
        };
        constructor(source) {
            super(source);
            FeatureFieldExtractor.extract基础文字样式(source, this);
            FeatureFieldExtractor.extract常规文本框专用(source, this);
            FeatureFieldExtractor.extract文本内容(source, this);
        }
        render() {
            CanvasRuntime.特性一_布局计算_Renderer.getInstance().render(this, UILabelNodeClass.DEFAULT);
            CanvasRuntime.特性八_基础文字样式_Renderer.getInstance().render(this, UILabelNodeClass.DEFAULT);
            return () => CanvasRuntime.特性十二_常规文本框专用_Renderer.getInstance().render(this, UILabelNodeClass.DEFAULT);
        }
    }
    CanvasRuntime.UILabelNodeClass = UILabelNodeClass;
    class TextProNodeClass extends CanvasNodeModel {
        type = 'TextPro';
        text = null;
        legacyText = null;
        fontSize = null;
        textAlignment = null;
        lineSpacing = null;
        characterSpacing = null;
        fontStyle = null;
        color = null;
        boolBestFit = null;
        outlineColor = null;
        outlineDistance = null;
        outlineWidth = null;
        faceDilate = null;
        gradientTopLeft = null;
        gradientTopRight = null;
        gradientBottomLeft = null;
        gradientBottomRight = null;
        vertexGradientEnabled = null;
        underlayEnabled = null;
        underlayColor = null;
        underlayOffset = null;
        underlaySoftness = null;
        bevelEnabled = null;
        bevel = null;
        bevelWidth = null;
        bevelOffset = null;
        bevelRoundness = null;
        bevelClamp = null;
        lightAngle = null;
        specularColor = null;
        specularPower = null;
        reflectivity = null;
        diffuse = null;
        ambient = null;
        glowEnabled = null;
        glowColor = null;
        glowOffset = null;
        glowInner = null;
        glowOuter = null;
        glowPower = null;
        static DEFAULT = {
            name: '',
            pos: { x: 0, y: 0, z: 0 },
            legacyPos: { x: 0, y: 0, z: 0 },
            size: { x: 100, y: 100, z: 0 },
            parentAnchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            anchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            widthExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            heightExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            rot: 0,
            text: '',
            legacyText: '',
            fontSize: 36,
            textAlignment: CanvasRuntime.TextAnchor.MIDDLE_CENTER,
            lineSpacing: 0,
            characterSpacing: 0,
            fontStyle: 0,
            color: { r: 255, g: 255, b: 255, a: 255, palette: null },
            boolBestFit: true,
            outlineColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            outlineDistance: { x: 0, y: 0, z: 0 },
            outlineWidth: 0,
            faceDilate: 0,
            gradientTopLeft: { r: 255, g: 255, b: 255, a: 255, palette: null },
            gradientTopRight: { r: 255, g: 255, b: 255, a: 255, palette: null },
            gradientBottomLeft: { r: 255, g: 255, b: 255, a: 255, palette: null },
            gradientBottomRight: { r: 255, g: 255, b: 255, a: 255, palette: null },
            vertexGradientEnabled: false,
            underlayEnabled: false,
            underlayColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            underlayOffset: { x: 0, y: 0, z: 0 },
            underlaySoftness: 0,
            bevelEnabled: false,
            bevel: 0,
            bevelWidth: 0,
            bevelOffset: 0,
            bevelRoundness: 0,
            bevelClamp: 0,
            lightAngle: 0,
            specularColor: { r: 255, g: 255, b: 255, a: 255, palette: null },
            specularPower: 0,
            reflectivity: 0,
            diffuse: 0,
            ambient: 0,
            glowEnabled: false,
            glowColor: { r: 255, g: 255, b: 255, a: 255, palette: null },
            glowOffset: 0,
            glowInner: 0,
            glowOuter: 0,
            glowPower: 0
        };
        constructor(source) {
            super(source);
            FeatureFieldExtractor.extract基础文字样式(source, this);
            FeatureFieldExtractor.extract特效文本框专用(source, this);
            FeatureFieldExtractor.extract文本内容(source, this);
        }
        render() {
            CanvasRuntime.特性一_布局计算_Renderer.getInstance().render(this, TextProNodeClass.DEFAULT);
            CanvasRuntime.特性八_基础文字样式_Renderer.getInstance().render(this, TextProNodeClass.DEFAULT);
            return () => CanvasRuntime.特性十三_特效文本框专用_Renderer.getInstance().render(this, TextProNodeClass.DEFAULT);
        }
    }
    CanvasRuntime.TextProNodeClass = TextProNodeClass;
    class UIInputNodeClass extends CanvasNodeModel {
        type = 'UIInput';
        color = null;
        borderWidth = null;
        radius = null;
        slicedPicGuid = null;
        slicedBorderLB = null;
        slicedBorderRT = null;
        slicedRectLB = null;
        slicedRectRT = null;
        shadowColor = null;
        shadewDistance = null;
        outlineColor = null;
        outlineDistance = null;
        text = null;
        legacyText = null;
        fontSize = null;
        textAlignment = null;
        lineSpacing = null;
        characterSpacing = null;
        fontStyle = null;
        multiLine = null;
        contentType = null;
        labelColor = null;
        static DEFAULT = {
            name: '',
            pos: { x: 0, y: 0, z: 0 },
            legacyPos: { x: 0, y: 0, z: 0 },
            size: { x: 100, y: 100, z: 0 },
            parentAnchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            anchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            widthExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            heightExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            rot: 0,
            color: { r: 255, g: 255, b: 255, a: 255, palette: null },
            borderWidth: 0,
            radius: 0,
            slicedPicGuid: '',
            slicedBorderLB: { x: 0, y: 0, z: 0 },
            slicedBorderRT: { x: 0, y: 0, z: 0 },
            slicedRectLB: { x: 0, y: 0, z: 0 },
            slicedRectRT: { x: 0, y: 0, z: 0 },
            shadowColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            shadewDistance: { x: 0, y: 0, z: 0 },
            outlineColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            outlineDistance: { x: 0, y: 0, z: 0 },
            text: '',
            legacyText: '',
            fontSize: 32,
            textAlignment: CanvasRuntime.TextAnchor.MIDDLE_LEFT,
            lineSpacing: 0,
            characterSpacing: 0,
            fontStyle: 0,
            multiLine: false,
            contentType: CanvasRuntime.UIInputContentType.STANDARD,
            labelColor: { r: 0, g: 0, b: 0, a: 255, palette: null }
        };
        constructor(source) {
            super(source);
            FeatureFieldExtractor.extract方框绘制(source, this);
            FeatureFieldExtractor.extract通用阴影描边(source, this);
            FeatureFieldExtractor.extract基础文字样式(source, this);
            FeatureFieldExtractor.extract输入框专用(source, this);
            FeatureFieldExtractor.extract文本内容(source, this);
        }
        render() {
            CanvasRuntime.特性一_布局计算_Renderer.getInstance().render(this, UIInputNodeClass.DEFAULT);
            CanvasRuntime.特性二_方框绘制_Renderer.getInstance().render(this, UIInputNodeClass.DEFAULT);
            CanvasRuntime.特性六_通用阴影描边_Renderer.getInstance().render(this, UIInputNodeClass.DEFAULT);
            CanvasRuntime.特性八_基础文字样式_Renderer.getInstance().render(this, UIInputNodeClass.DEFAULT);
            CanvasRuntime.特性十_输入框专用_Renderer.getInstance().render(this, UIInputNodeClass.DEFAULT);
        }
    }
    CanvasRuntime.UIInputNodeClass = UIInputNodeClass;
    class UIRawImageNodeClass extends CanvasNodeModel {
        type = 'UIRawImage';
        shadowColor = null;
        shadewDistance = null;
        outlineColor = null;
        outlineDistance = null;
        color = null;
        fileGuid = null;
        softMaskGuid = null;
        static DEFAULT = {
            name: '',
            pos: { x: 0, y: 0, z: 0 },
            legacyPos: { x: 0, y: 0, z: 0 },
            size: { x: 100, y: 100, z: 0 },
            parentAnchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            anchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            widthExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            heightExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            rot: 0,
            shadowColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            shadewDistance: { x: 0, y: 0, z: 0 },
            outlineColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            outlineDistance: { x: 0, y: 0, z: 0 },
            color: { r: 255, g: 255, b: 255, a: 255, palette: null },
            fileGuid: '',
            softMaskGuid: ''
        };
        constructor(source) {
            super(source);
            FeatureFieldExtractor.extract原始图片(source, this);
            FeatureFieldExtractor.extract通用阴影描边(source, this);
        }
        render() {
            CanvasRuntime.特性一_布局计算_Renderer.getInstance().render(this, UIRawImageNodeClass.DEFAULT);
            CanvasRuntime.特性十四_原始图片_Renderer.getInstance().render(this, UIRawImageNodeClass.DEFAULT);
            CanvasRuntime.特性六_通用阴影描边_Renderer.getInstance().render(this, UIRawImageNodeClass.DEFAULT);
        }
    }
    CanvasRuntime.UIRawImageNodeClass = UIRawImageNodeClass;
    class UISpineNodeClass extends CanvasNodeModel {
        type = 'UISpine';
        shadowColor = null;
        shadewDistance = null;
        outlineColor = null;
        outlineDistance = null;
        color = null;
        nameInBundle = null;
        atlasGuid = null;
        skelGuid = null;
        jsonGuid = null;
        pngGuids = null;
        animIndex = null;
        skinIndex = null;
        static DEFAULT = {
            name: '',
            pos: { x: 0, y: 0, z: 0 },
            legacyPos: { x: 0, y: 0, z: 0 },
            size: { x: 100, y: 100, z: 0 },
            parentAnchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            anchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            widthExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            heightExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            rot: 0,
            shadowColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            shadewDistance: { x: 0, y: 0, z: 0 },
            outlineColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            outlineDistance: { x: 0, y: 0, z: 0 },
            color: { r: 255, g: 255, b: 255, a: 255, palette: null },
            nameInBundle: null,
            atlasGuid: '',
            skelGuid: '',
            jsonGuid: '',
            pngGuids: [],
            animIndex: 0,
            skinIndex: 0
        };
        constructor(source) {
            super(source);
            FeatureFieldExtractor.extractSpine(source, this);
            FeatureFieldExtractor.extract通用阴影描边(source, this);
        }
        render() {
            CanvasRuntime.特性一_布局计算_Renderer.getInstance().render(this, UISpineNodeClass.DEFAULT);
            CanvasRuntime.特性十五_Spine动画_Renderer.getInstance().render(this, UISpineNodeClass.DEFAULT);
            CanvasRuntime.特性六_通用阴影描边_Renderer.getInstance().render(this, UISpineNodeClass.DEFAULT);
        }
    }
    CanvasRuntime.UISpineNodeClass = UISpineNodeClass;
    class ScrollRectNodeClass extends CanvasNodeModel {
        type = 'ScrollRect';
        color = null;
        borderWidth = null;
        radius = null;
        slicedPicGuid = null;
        slicedBorderLB = null;
        slicedBorderRT = null;
        slicedRectLB = null;
        slicedRectRT = null;
        fillMethod = null;
        fillAmount = null;
        mask = null;
        cellSize = null;
        layoutSpacing = null;
        layoutPadding = null;
        childAlignment = null;
        verticalSpacing = null;
        horizontalSpacing = null;
        childExpandWidth = null;
        childExpandHeight = null;
        shadowColor = null;
        shadewDistance = null;
        outlineColor = null;
        outlineDistance = null;
        scrollHorizontalDisabled = null;
        scrollVerticalDisabled = null;
        static DEFAULT = {
            name: '',
            pos: { x: 0, y: 0, z: 0 },
            legacyPos: { x: 0, y: 0, z: 0 },
            size: { x: 100, y: 100, z: 0 },
            parentAnchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            anchor: CanvasRuntime.TextAnchor.LOWER_LEFT,
            widthExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            heightExtend: CanvasRuntime.ExtentType.ABSOLUTE,
            rot: 0,
            color: { r: 255, g: 255, b: 255, a: 255, palette: null },
            borderWidth: 0,
            radius: 0,
            slicedPicGuid: '',
            slicedBorderLB: { x: 0, y: 0, z: 0 },
            slicedBorderRT: { x: 0, y: 0, z: 0 },
            slicedRectLB: { x: 0, y: 0, z: 0 },
            slicedRectRT: { x: 0, y: 0, z: 0 },
            fillMethod: CanvasRuntime.FillMethodType.NONE,
            fillAmount: 1,
            mask: false,
            cellSize: { x: 100, y: 100, z: 0 },
            layoutSpacing: { x: 0, y: 0, z: 0 },
            layoutPadding: { x: 0, y: 0, z: 0 },
            childAlignment: CanvasRuntime.TextAnchor.UPPER_CENTER,
            verticalSpacing: 0,
            horizontalSpacing: 0,
            childExpandWidth: false,
            childExpandHeight: false,
            shadowColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            shadewDistance: { x: 0, y: 0, z: 0 },
            outlineColor: { r: 0, g: 0, b: 0, a: 0, palette: null },
            outlineDistance: { x: 0, y: 0, z: 0 },
            scrollHorizontalDisabled: false,
            scrollVerticalDisabled: false
        };
        constructor(source) {
            super(source);
            FeatureFieldExtractor.extract方框绘制(source, this);
            FeatureFieldExtractor.extract填充(source, this);
            FeatureFieldExtractor.extract遮罩(source, this);
            FeatureFieldExtractor.extract子元素排版(source, this);
            FeatureFieldExtractor.extract滑动面板(source, this);
            FeatureFieldExtractor.extract通用阴影描边(source, this);
        }
        render() {
            CanvasRuntime.特性一_布局计算_Renderer.getInstance().render(this, ScrollRectNodeClass.DEFAULT);
            CanvasRuntime.特性二_方框绘制_Renderer.getInstance().render(this, ScrollRectNodeClass.DEFAULT);
            CanvasRuntime.特性四_遮罩_Renderer.getInstance().render(this, ScrollRectNodeClass.DEFAULT);
            CanvasRuntime.特性五_子元素排版_Renderer.getInstance().render(this, ScrollRectNodeClass.DEFAULT);
            CanvasRuntime.特性六_通用阴影描边_Renderer.getInstance().render(this, ScrollRectNodeClass.DEFAULT);
        }
    }
    CanvasRuntime.ScrollRectNodeClass = ScrollRectNodeClass;
    class FeatureFieldExtractor {
        static extract方框绘制(elem, target) {
            target.color = CanvasRuntime.FieldExtractor.color(elem, 'color');
            target.borderWidth = CanvasRuntime.FieldExtractor.number(elem, 'borderwidth');
            target.radius = CanvasRuntime.FieldExtractor.number(elem, 'radius');
            target.slicedPicGuid = CanvasRuntime.FieldExtractor.string(elem, 'slicedpicguid');
            target.slicedBorderLB = CanvasRuntime.FieldExtractor.vector3(elem, 'slicedborderlb');
            target.slicedBorderRT = CanvasRuntime.FieldExtractor.vector3(elem, 'slicedborderrt');
            target.slicedRectLB = CanvasRuntime.FieldExtractor.vector3(elem, 'slicedrectlb');
            target.slicedRectRT = CanvasRuntime.FieldExtractor.vector3(elem, 'slicedrectrt');
        }
        static extract填充(elem, target) {
            target.fillMethod = CanvasRuntime.FieldExtractor.intInRange(elem, 'fillmethod', -1, 4, 'FillMethodType');
            target.fillAmount = CanvasRuntime.FieldExtractor.number(elem, 'fillamount');
        }
        static extract遮罩(elem, target) {
            target.mask = CanvasRuntime.FieldExtractor.bool01(elem, 'mask') !== null;
        }
        static extract子元素排版(elem, target) {
            target.cellSize = CanvasRuntime.FieldExtractor.vector3(elem, 'cellsize');
            target.layoutSpacing = CanvasRuntime.FieldExtractor.vector3(elem, 'layoutspacing');
            target.layoutPadding = CanvasRuntime.FieldExtractor.vector3(elem, 'layoutpadding');
            target.childAlignment = CanvasRuntime.FieldExtractor.intInRange(elem, 'childalignment', 0, 8, 'TextAnchor');
            target.verticalSpacing = CanvasRuntime.FieldExtractor.number(elem, 'verticalspacing');
            target.horizontalSpacing = CanvasRuntime.FieldExtractor.number(elem, 'horizontalspacing');
            target.childExpandWidth = elem.hasAttribute('childexpandwidth');
            target.childExpandHeight = elem.hasAttribute('childexpandheight');
        }
        static extract通用阴影描边(elem, target) {
            target.shadowColor = CanvasRuntime.FieldExtractor.color(elem, 'shadowcolor');
            target.shadewDistance = CanvasRuntime.FieldExtractor.vector3(elem, 'shadowdistance');
            target.outlineColor = CanvasRuntime.FieldExtractor.color(elem, 'outlinecolor');
            target.outlineDistance = CanvasRuntime.FieldExtractor.vector3(elem, 'outlinedistance');
        }
        static extract按钮特有(elem, target) {
            target.buttonText = CanvasRuntime.FieldExtractor.rawString(elem, 'text');
            target.color = CanvasRuntime.FieldExtractor.color(elem, 'color');
            target.clickCBName = CanvasRuntime.FieldExtractor.string(elem, 'clickcbname');
            target.pressCBName = CanvasRuntime.FieldExtractor.string(elem, 'presscbname');
            target.releaseCBName = CanvasRuntime.FieldExtractor.string(elem, 'releasecbname');
        }
        static extract基础文字样式(elem, target) {
            target.fontSize = CanvasRuntime.FieldExtractor.number(elem, 'fontsize');
            target.textAlignment = CanvasRuntime.FieldExtractor.intInRange(elem, 'alignment', 0, 8, 'TextAnchor');
            target.lineSpacing = CanvasRuntime.FieldExtractor.number(elem, 'linespacing');
            target.characterSpacing = CanvasRuntime.FieldExtractor.number(elem, 'characterspacing');
            target.fontStyle = CanvasRuntime.FieldExtractor.number(elem, 'fontstyle');
        }
        static extract滑动面板(elem, target) {
            target.scrollHorizontalDisabled = CanvasRuntime.FieldExtractor.bool01(elem, 'scrollhorizontaldisabled') !== null;
            target.scrollVerticalDisabled = CanvasRuntime.FieldExtractor.bool01(elem, 'scrollverticaldisabled') !== null;
        }
        static extract输入框专用(elem, target) {
            target.multiLine = CanvasRuntime.FieldExtractor.bool01(elem, 'multiline');
            target.contentType = CanvasRuntime.FieldExtractor.intInRange(elem, 'contenttype', 0, 3, 'UIInput.ContentType');
            target.labelColor = CanvasRuntime.FieldExtractor.color(elem, 'textcolor');
        }
        static extract常规文本框专用(elem, target) {
            target.color = CanvasRuntime.FieldExtractor.color(elem, 'color');
            target.lightFont = CanvasRuntime.FieldExtractor.bool01(elem, 'lightfont');
            target.boolBestFit = CanvasRuntime.FieldExtractor.bool01(elem, 'boolbestfit');
            target.outlineColor = CanvasRuntime.FieldExtractor.color(elem, 'outlinecolor');
            target.outlineDistance = CanvasRuntime.FieldExtractor.vector3(elem, 'outlinedistance');
            target.outlineWidth = CanvasRuntime.FieldExtractor.number(elem, 'outlinewidth');
        }
        static extract特效文本框专用(elem, target) {
            target.color = CanvasRuntime.FieldExtractor.color(elem, 'color');
            target.boolBestFit = CanvasRuntime.FieldExtractor.bool01(elem, 'boolbestfit');
            target.outlineColor = CanvasRuntime.FieldExtractor.color(elem, 'outlinecolor');
            target.outlineDistance = CanvasRuntime.FieldExtractor.vector3(elem, 'outlinedistance');
            target.outlineWidth = CanvasRuntime.FieldExtractor.number(elem, 'outlinewidth');
            target.faceDilate = CanvasRuntime.FieldExtractor.number(elem, 'facedilate');
            target.gradientTopLeft = CanvasRuntime.FieldExtractor.color(elem, 'gradienttopleft');
            target.gradientTopRight = CanvasRuntime.FieldExtractor.color(elem, 'gradienttopright');
            target.gradientBottomLeft = CanvasRuntime.FieldExtractor.color(elem, 'gradientbottomleft');
            target.gradientBottomRight = CanvasRuntime.FieldExtractor.color(elem, 'gradientbottomright');
            target.vertexGradientEnabled = CanvasRuntime.FieldExtractor.bool01(elem, 'vertexgradientenabled');
            target.underlayEnabled = CanvasRuntime.FieldExtractor.bool01(elem, 'underlayenabled');
            target.underlayColor = CanvasRuntime.FieldExtractor.color(elem, 'underlaycolor');
            target.underlayOffset = CanvasRuntime.FieldExtractor.vector3(elem, 'underlayoffset');
            target.underlaySoftness = CanvasRuntime.FieldExtractor.number(elem, 'underlaysoftness');
            target.glowEnabled = CanvasRuntime.FieldExtractor.bool01(elem, 'glowenabled');
            target.glowColor = CanvasRuntime.FieldExtractor.color(elem, 'glowcolor');
            target.glowOffset = CanvasRuntime.FieldExtractor.number(elem, 'glowoffset');
            target.glowInner = CanvasRuntime.FieldExtractor.number(elem, 'glowinner');
            target.glowOuter = CanvasRuntime.FieldExtractor.number(elem, 'glowouter');
            target.glowPower = CanvasRuntime.FieldExtractor.number(elem, 'glowpower');
            target.bevelEnabled = CanvasRuntime.FieldExtractor.bool01(elem, 'bevelenabled');
            target.bevel = CanvasRuntime.FieldExtractor.number(elem, 'bevel');
            target.bevelWidth = CanvasRuntime.FieldExtractor.number(elem, 'bevelwidth');
            target.bevelOffset = CanvasRuntime.FieldExtractor.number(elem, 'beveloffset');
            target.bevelRoundness = CanvasRuntime.FieldExtractor.number(elem, 'bevelroundness');
            target.bevelClamp = CanvasRuntime.FieldExtractor.number(elem, 'bevelclamp');
            target.lightAngle = CanvasRuntime.FieldExtractor.number(elem, 'lightangle');
            target.specularColor = CanvasRuntime.FieldExtractor.color(elem, 'specularcolor');
            target.specularPower = CanvasRuntime.FieldExtractor.number(elem, 'specularpower');
            target.reflectivity = CanvasRuntime.FieldExtractor.number(elem, 'reflectivity');
            target.diffuse = CanvasRuntime.FieldExtractor.number(elem, 'diffuse');
            target.ambient = CanvasRuntime.FieldExtractor.number(elem, 'ambient');
        }
        static extract原始图片(elem, target) {
            target.color = CanvasRuntime.FieldExtractor.color(elem, 'color');
            target.fileGuid = CanvasRuntime.FieldExtractor.string(elem, 'fileguid');
            target.softMaskGuid = CanvasRuntime.FieldExtractor.string(elem, 'softmaskguid');
        }
        static extractSpine(elem, target) {
            target.color = CanvasRuntime.FieldExtractor.color(elem, 'color');
            target.nameInBundle = CanvasRuntime.FieldExtractor.rawString(elem, 'nameinbundle');
            target.atlasGuid = CanvasRuntime.FieldExtractor.string(elem, 'atlasguid');
            target.skelGuid = CanvasRuntime.FieldExtractor.string(elem, 'skelguid');
            target.jsonGuid = CanvasRuntime.FieldExtractor.string(elem, 'jsonguid');
            target.pngGuids = CanvasRuntime.FieldExtractor.stringList(elem, 'pngguids');
            target.animIndex = CanvasRuntime.FieldExtractor.long(elem, 'animindex');
            target.skinIndex = CanvasRuntime.FieldExtractor.long(elem, 'skinindex');
        }
        static extract文本内容(elem, target) {
            target.text = CanvasRuntime.FieldExtractor.rawString(elem, 'text');
            target.legacyText = null;
        }
    }
    CanvasRuntime.FeatureFieldExtractor = FeatureFieldExtractor;
})(CanvasRuntime || (CanvasRuntime = {}));
var CanvasRuntime;
(function (CanvasRuntime) {
    class ValueResolver {
        static parseNumber(value, hint) {
            const num = Number(value);
            if (!Number.isFinite(num)) {
                throw new Error(`${hint} 必须为数值： ${value}`);
            }
            return num;
        }
        static mergeFeatureFields(inputValues, defaultValues, hint, requiredFields) {
            const effectiveValues = { ...defaultValues };
            const keys = Object.keys(defaultValues);
            for (const key of keys) {
                const inputValue = inputValues[key];
                if (inputValue === undefined) {
                    throw new Error(`${hint}.${String(key)} 未定义：输入值禁止 undefined`);
                }
                if (inputValue !== null) {
                    effectiveValues[key] = inputValue;
                }
            }
            for (const field of requiredFields) {
                const value = effectiveValues[field];
                if (value === null || value === undefined) {
                    throw new Error(`${hint}.${String(field)} 缺失必要字段`);
                }
            }
            return effectiveValues;
        }
        static requireNonNullValue(value, hint) {
            if (value === null) {
                throw new Error(`${hint} 为 null`);
            }
            return value;
        }
        static requireAssignedRuntimeValue(value, hint) {
            if (value === undefined) {
                throw new Error(`${hint} 为 undefined：运行时字段尚未赋值`);
            }
            return value;
        }
        static requireAssignedRuntimeField(target, key, hint) {
            if (target[key] === undefined) {
                throw new Error(`${hint} 为 undefined：运行时字段尚未赋值`);
            }
        }
    }
    CanvasRuntime.ValueResolver = ValueResolver;
    class CanvasColorValue {
        r;
        g;
        b;
        a;
        palette;
        constructor(r, g, b, a, palette = null) {
            this.r = r;
            this.g = g;
            this.b = b;
            this.a = a;
            this.palette = palette;
        }
        toCss() {
            const r = Math.round(this.r);
            const g = Math.round(this.g);
            const b = Math.round(this.b);
            const alpha = this.a / 255;
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
        static parseHtmlRgbaToColor255(value, hint) {
            if (typeof value !== 'string') {
                throw new Error(`${hint} rgba 格式错误: 非字符串`);
            }
            const body = value.slice(5, -1);
            const parts = body.split(',').map((p) => p.trim()).filter((p) => p.length > 0);
            if (parts.length !== 4) {
                throw new Error(`${hint} rgba 格式错误: ${value}`);
            }
            const r = ValueResolver.parseNumber(parts[0], `${hint}.rgba.r`);
            const g = ValueResolver.parseNumber(parts[1], `${hint}.rgba.g`);
            const b = ValueResolver.parseNumber(parts[2], `${hint}.rgba.b`);
            const a = ValueResolver.parseNumber(parts[3], `${hint}.rgba.a`);
            if (r < 0 || g < 0 || b < 0 || a < 0 || a > 255) {
                throw new Error(`${hint} rgba 分量范围必须是 RGB>=0 且 A=0..255: ${value}`);
            }
            return new CanvasColorValue(r, g, b, a);
        }
        static parseHtmlPaletteToColor255(value, hint) {
            if (typeof value !== 'string') {
                throw new Error(`${hint} palette 格式错误: 非字符串`);
            }
            const name = value.slice(8, -1).trim();
            if (!name) {
                throw new Error(`${hint} 调色板名称为空`);
            }
            const color = window.CANVAS_PALETTE?.[name];
            if (!color) {
                CanvasRenderEntry.reportCanvasPreviewError('palette-not-found', new Error(`调色板未找到: ${name}`), 'warning');
                return new CanvasColorValue(255, 255, 255, 255);
            }
            return new CanvasColorValue(color.r, color.g, color.b, color.a, name);
        }
        static radialFillPoints(method, amount) {
            const center = method === CanvasRuntime.FillMethodType.RADIAL_90 ? { x: 0, y: 100 } :
                method === CanvasRuntime.FillMethodType.RADIAL_180 ? { x: 50, y: 100 } :
                    { x: 50, y: 50 };
            const boundary = method === CanvasRuntime.FillMethodType.RADIAL_90
                ? [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]
                : method === CanvasRuntime.FillMethodType.RADIAL_180
                    ? [{ x: 0, y: 100 }, { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]
                    : [{ x: 50, y: 100 }, { x: 0, y: 100 }, { x: 0, y: 50 }, { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 100, y: 100 }, { x: 50, y: 100 }];
            const segmentCount = boundary.length - 1;
            const scaledAmount = amount * segmentCount;
            const segmentIndex = Math.min(Math.floor(scaledAmount), segmentCount - 1);
            const segmentProgress = scaledAmount - segmentIndex;
            const interpolation = segmentIndex % 2 === 0
                ? Math.tan(segmentProgress * Math.PI / 4)
                : 1 - Math.tan((1 - segmentProgress) * Math.PI / 4);
            const start = boundary[segmentIndex];
            const end = boundary[segmentIndex + 1];
            return [
                center,
                ...boundary.slice(0, segmentIndex + 1),
                { x: start.x + (end.x - start.x) * interpolation, y: start.y + (end.y - start.y) * interpolation }
            ];
        }
        static toCss(color) {
            return new CanvasColorValue(color.r, color.g, color.b, color.a, color.palette).toCss();
        }
        static fromRichText(value) {
            const colorText = value.trim();
            if (colorText.startsWith('#')) {
                const hex = colorText.slice(1);
                if (hex.length === 8) {
                    const r = parseInt(hex.slice(0, 2), 16);
                    const g = parseInt(hex.slice(2, 4), 16);
                    const b = parseInt(hex.slice(4, 6), 16);
                    const a = parseInt(hex.slice(6, 8), 16);
                    if (!isFinite(r) || !isFinite(g) || !isFinite(b) || !isFinite(a)) {
                        throw new Error(`富文本颜色十六进制格式错误: ${value}`);
                    }
                    return new CanvasColorValue(r, g, b, a);
                }
                if (hex.length === 6) {
                    const r = parseInt(hex.slice(0, 2), 16);
                    const g = parseInt(hex.slice(2, 4), 16);
                    const b = parseInt(hex.slice(4, 6), 16);
                    if (!isFinite(r) || !isFinite(g) || !isFinite(b)) {
                        throw new Error(`富文本颜色十六进制格式错误: ${value}`);
                    }
                    return new CanvasColorValue(r, g, b, 255);
                }
            }
            throw new Error(`富文本颜色格式错误，只支持十六进制 #RRGGBB 或 #RRGGBBAA: ${value}`);
        }
    }
    CanvasRuntime.CanvasColorValue = CanvasColorValue;
    class GuidUtils {
        static WHITE_IMAGE_URL = 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%221%22%20height=%221%22%20viewBox=%220%200%201%201%22%3E%3Crect%20x=%220%22%20y=%220%22%20width=%221%22%20height=%221%22%20fill=%22white%22/%3E%3C/svg%3E';
        static isValid(guid) {
            return /^[0-9a-f]{32}$/i.test(guid);
        }
        static fallbackWhite(guid, reason, path) {
            const pathInfo = path ? ` [${path}]` : '';
            CanvasRenderEntry.reportCanvasPreviewError('load-image-fallback-white', new Error(`GUID=${guid}${pathInfo} ${reason}`), 'warning');
            return GuidUtils.WHITE_IMAGE_URL;
        }
        static loadImage(guid, path) {
            if (!guid || !GuidUtils.isValid(guid)) {
                return GuidUtils.fallbackWhite(guid || '<empty>', '无效GUID', path);
            }
            const previewMode = window.CANVAS_PREVIEW_MODE;
            const mappings = (previewMode === 'standalone' || previewMode === 'inline')
                ? window.CANVAS_STANDALONE_GUID_RESOURCE_URLS
                : window.ALL_GUID_RESOURCE_URLS;
            const mappedImageUrl = mappings?.[guid];
            if (!mappedImageUrl) {
                return GuidUtils.fallbackWhite(guid, 'Blob 未命中', path);
            }
            return mappedImageUrl;
        }
        static loadSpineResource(guid, path) {
            if (!guid || !GuidUtils.isValid(guid)) {
                throw new Error(`Spine资源 GUID 无效: ${guid || '<empty>'}${path ? ` [${path}]` : ''}`);
            }
            const previewMode = window.CANVAS_PREVIEW_MODE;
            const mappings = (previewMode === 'standalone' || previewMode === 'inline')
                ? window.CANVAS_STANDALONE_GUID_RESOURCE_URLS
                : window.ALL_GUID_RESOURCE_URLS;
            const resourceUrl = mappings?.[guid];
            if (!resourceUrl) {
                throw new Error(`Spine资源未命中: ${guid}${path ? ` [${path}]` : ''}`);
            }
            return resourceUrl;
        }
    }
    CanvasRuntime.GuidUtils = GuidUtils;
})(CanvasRuntime || (CanvasRuntime = {}));
(function (CanvasRuntime) {
    class RichTextParser {
        static FONT_FAMILY = '"ToolkitAlibabaPuHuiTiMedium"';
        static BEST_FIT_FALLBACK_MIN_SIZE = 12;
        static LEGACY_TEXT_DEFAULT_MAX_SIZE = 300;
        static BUTTON_LEGACY_MIN_SIZE = 3;
        static BUTTON_LEGACY_MAX_SIZE = 55;
        static TEXTPRO_DEFAULT_MAX_SIZE = 300;
        static measureCanvas = null;
        static measureRoot = null;
        static hasRichTextTags(text) {
            return /<(color|size)=/.test(text);
        }
        static async loadRequiredFonts() {
            try {
                const faces = await document.fonts.load(`400 16px ${RichTextParser.FONT_FAMILY}`);
                if (faces.length === 0)
                    throw new Error('页面没有注册该字体');
            }
            catch (err) {
                throw new Error(`Canvas 字体加载失败: ${RichTextParser.FONT_FAMILY}; ${RichTextParser.describeError(err)}`);
            }
        }
        static describeError(err) {
            if (err instanceof Error) {
                return err.message;
            }
            return String(err);
        }
        static getBaseLineHeightPx(fontFamily, fontWeight, fontSizePx, isTextPro) {
            if (isTextPro) {
                return Math.max(1, fontSizePx);
            }
            if (!RichTextParser.measureCanvas) {
                RichTextParser.measureCanvas = document.createElement('canvas');
            }
            const ctx = RichTextParser.measureCanvas.getContext('2d');
            if (!ctx) {
                throw new Error('RichTextParser 获取 2d 上下文失败');
            }
            ctx.font = `${fontWeight} ${fontSizePx}px ${fontFamily}`;
            const metrics = ctx.measureText('国Ag');
            const fontBoxHeight = (metrics.fontBoundingBoxAscent ?? 0) + (metrics.fontBoundingBoxDescent ?? 0);
            if (fontBoxHeight > 0) {
                return fontBoxHeight;
            }
            const emHeight = (metrics.emHeightAscent ?? 0) + (metrics.emHeightDescent ?? 0);
            if (emHeight > 0) {
                return emHeight;
            }
            const actualHeight = (metrics.actualBoundingBoxAscent ?? 0) + (metrics.actualBoundingBoxDescent ?? 0);
            if (actualHeight > 0) {
                return actualHeight;
            }
            throw new Error(`字体度量获取失败: ${fontWeight} ${fontSizePx}px ${fontFamily}`);
        }
        static ensureMeasureRoot() {
            if (!document.body) {
                throw new Error('RichTextParser.measureRoot 创建失败：document.body 不存在');
            }
            if (!RichTextParser.measureRoot || !RichTextParser.measureRoot.parentElement) {
                const measureRoot = document.createElement('div');
                measureRoot.classList.add('canvas-render-generated', 'canvas-render-measure-root');
                measureRoot.style.position = 'fixed';
                measureRoot.style.left = '0';
                measureRoot.style.top = '0';
                measureRoot.style.width = '0';
                measureRoot.style.height = '0';
                measureRoot.style.overflow = 'hidden';
                measureRoot.style.opacity = '0';
                measureRoot.style.pointerEvents = 'none';
                measureRoot.style.zIndex = '-1';
                document.body.appendChild(measureRoot);
                RichTextParser.measureRoot = measureRoot;
            }
            return RichTextParser.measureRoot;
        }
        static createBestFitProbe(config) {
            if (config.size.x <= 0 || config.size.y <= 0) {
                throw new Error(`RichTextParser.bestFit 尺寸非法: ${config.size.x} x ${config.size.y}`);
            }
            const probe = document.createElement('div');
            probe.classList.add('canvas-render-generated', 'canvas-render-best-fit-probe');
            probe.style.position = 'absolute';
            probe.style.left = '0';
            probe.style.top = '0';
            probe.style.width = `${config.size.x}px`;
            probe.style.minWidth = `${config.size.x}px`;
            probe.style.maxWidth = `${config.size.x}px`;
            probe.style.height = 'auto';
            probe.style.maxHeight = 'none';
            probe.style.boxSizing = 'border-box';
            probe.style.whiteSpace = 'normal';
            probe.style.overflow = 'visible';
            const content = RichTextParser.parse(config.text, config.fontSize, new CanvasRuntime.CanvasColorValue(255, 255, 255, 255), config.lineSpacing, config.isTextPro, config.fontStyle, config.characterSpacing);
            content.style.display = 'block';
            content.style.width = '100%';
            probe.appendChild(content);
            return probe;
        }
        static doesBestFitProbeFit(config) {
            const measureRoot = RichTextParser.ensureMeasureRoot();
            const probe = RichTextParser.createBestFitProbe(config);
            measureRoot.appendChild(probe);
            const range = document.createRange();
            range.selectNodeContents(probe.firstElementChild);
            const bounds = probe.getBoundingClientRect();
            const fitsWidth = Array.from(range.getClientRects()).every(rect => rect.right <= bounds.right);
            const fitsHeight = bounds.height <= config.size.y;
            probe.remove();
            return fitsWidth && fitsHeight;
        }
        static calculateBestFitFontSizeForLegacyText(config) {
            const minFontSize = Math.ceil(config.minFontSize);
            const maxFontSize = Math.floor(config.maxFontSize);
            if (maxFontSize < minFontSize) {
                throw new Error(`Legacy best-fit 范围非法: ${config.minFontSize}..${config.maxFontSize}`);
            }
            if (config.text.length === 0) {
                return maxFontSize;
            }
            for (let fontSize = maxFontSize; fontSize >= minFontSize; fontSize--) {
                if (RichTextParser.doesBestFitProbeFit({
                    text: config.text,
                    size: config.size,
                    fontSize,
                    lineSpacing: config.lineSpacing,
                    characterSpacing: 0,
                    isTextPro: false,
                    fontStyle: config.fontStyle
                })) {
                    return fontSize;
                }
            }
            return minFontSize;
        }
        static calculateBestFitFontSizeForTextPro(config) {
            const minFontSize = config.minFontSize;
            const maxFontSize = config.maxFontSize;
            if (maxFontSize < minFontSize) {
                throw new Error(`TextPro best-fit 范围非法: ${config.minFontSize}..${config.maxFontSize}`);
            }
            if (config.text.length === 0) {
                return maxFontSize;
            }
            const maxProbe = {
                text: config.text,
                size: config.size,
                fontSize: maxFontSize,
                lineSpacing: config.lineSpacing,
                characterSpacing: config.characterSpacing,
                isTextPro: true,
                fontStyle: config.fontStyle
            };
            if (RichTextParser.doesBestFitProbeFit(maxProbe)) {
                return maxFontSize;
            }
            let low = minFontSize;
            let high = maxFontSize;
            let best = minFontSize;
            const precisionPx = 1 / Math.max(1, window.devicePixelRatio || 1);
            while ((high - low) > precisionPx) {
                const mid = (low + high) / 2;
                if (RichTextParser.doesBestFitProbeFit({
                    text: config.text,
                    size: config.size,
                    fontSize: mid,
                    lineSpacing: config.lineSpacing,
                    characterSpacing: config.characterSpacing,
                    isTextPro: true,
                    fontStyle: config.fontStyle
                })) {
                    best = mid;
                    low = mid;
                }
                else {
                    high = mid;
                }
            }
            return Math.max(minFontSize, Math.min(best, maxFontSize));
        }
        static parse(text, defaultFontSize, defaultColor, lineSpacing, isTextPro, fontStyle = 0, characterSpacing = 0) {
            const container = document.createElement('span');
            container.classList.add('canvas-render-generated', 'canvas-render-text');
            container.style.fontSize = `${defaultFontSize}px`;
            container.style.color = CanvasRuntime.CanvasColorValue.toCss(defaultColor);
            const fontWeight = (fontStyle & 1) !== 0 ? '700' : '400';
            const fontFamily = RichTextParser.FONT_FAMILY;
            container.style.setProperty('font-weight', fontWeight, 'important');
            container.style.setProperty('font-family', fontFamily, 'important');
            if ((fontStyle & 2) !== 0) {
                container.style.setProperty('font-style', 'italic', 'important');
            }
            const decorations = [];
            if ((fontStyle & 4) !== 0) {
                decorations.push('underline');
            }
            if ((fontStyle & 64) !== 0) {
                decorations.push('line-through');
            }
            if (decorations.length > 0) {
                container.style.setProperty('text-decoration', decorations.join(' '), 'important');
            }
            const baseLineHeightPx = RichTextParser.getBaseLineHeightPx(fontFamily, fontWeight, defaultFontSize, isTextPro);
            if (isTextPro) {
                container.style.lineHeight = `${Math.max(1, baseLineHeightPx * (1 + lineSpacing / 100))}px`;
            }
            else {
                const ratio = Math.max(0.01, lineSpacing);
                container.style.lineHeight = `${Math.max(1, baseLineHeightPx * ratio)}px`;
            }
            text = text.replace(/\\n/g, '\n');
            const styleStack = {
                color: [defaultColor],
                size: [defaultFontSize]
            };
            let index = 0;
            while (index < text.length) {
                if (text[index] !== '<') {
                    const nextTagStart = text.indexOf('<', index);
                    const literalText = nextTagStart >= 0 ? text.slice(index, nextTagStart) : text.slice(index);
                    const currentColor = styleStack.color[styleStack.color.length - 1];
                    const currentSize = styleStack.size[styleStack.size.length - 1];
                    const lines = literalText.split('\n');
                    for (let i = 0; i < lines.length; i++) {
                        if (lines[i].length > 0) {
                            const span = document.createElement('span');
                            span.textContent = lines[i];
                            span.style.color = CanvasRuntime.CanvasColorValue.toCss(currentColor);
                            span.setAttribute('data-base-color', `${currentColor.r},${currentColor.g},${currentColor.b},${currentColor.a}`);
                            span.style.fontSize = `${currentSize}px`;
                            if (isTextPro)
                                span.style.letterSpacing = `${characterSpacing / 100}em`;
                            container.appendChild(span);
                        }
                        if (i < lines.length - 1) {
                            container.appendChild(document.createElement('br'));
                        }
                    }
                    index = nextTagStart >= 0 ? nextTagStart : text.length;
                    continue;
                }
                if (text.startsWith('</color>', index)) {
                    if (styleStack.color.length > 1) {
                        styleStack.color.pop();
                    }
                    index += '</color>'.length;
                    continue;
                }
                if (text.startsWith('</size>', index)) {
                    if (styleStack.size.length > 1) {
                        styleStack.size.pop();
                    }
                    index += '</size>'.length;
                    continue;
                }
                if (text.startsWith('<color=', index)) {
                    const tagEnd = text.indexOf('>', index + '<color='.length);
                    if (tagEnd >= 0) {
                        const tagValue = text.slice(index + '<color='.length, tagEnd);
                        const colorValue = CanvasRuntime.CanvasColorValue.fromRichText(tagValue);
                        styleStack.color.push(colorValue);
                        index = tagEnd + 1;
                        continue;
                    }
                }
                if (text.startsWith('<size=', index)) {
                    const tagEnd = text.indexOf('>', index + '<size='.length);
                    if (tagEnd >= 0) {
                        const tagValue = text.slice(index + '<size='.length, tagEnd);
                        const sizeValue = parseFloat(tagValue);
                        if (isNaN(sizeValue)) {
                            throw new Error(`富文本 size 非法: ${tagValue}`);
                        }
                        styleStack.size.push(sizeValue);
                        index = tagEnd + 1;
                        continue;
                    }
                }
                {
                    const currentColor = styleStack.color[styleStack.color.length - 1];
                    const currentSize = styleStack.size[styleStack.size.length - 1];
                    const span = document.createElement('span');
                    span.textContent = '<';
                    span.style.color = CanvasRuntime.CanvasColorValue.toCss(currentColor);
                    span.setAttribute('data-base-color', `${currentColor.r},${currentColor.g},${currentColor.b},${currentColor.a}`);
                    span.style.fontSize = `${currentSize}px`;
                    if (isTextPro)
                        span.style.letterSpacing = `${characterSpacing / 100}em`;
                    container.appendChild(span);
                    index++;
                }
            }
            return container;
        }
    }
    CanvasRuntime.RichTextParser = RichTextParser;
})(CanvasRuntime || (CanvasRuntime = {}));
(function (CanvasRuntime) {
    class CanvasEnumNameParser {
        static parse(typeName, name) {
            switch (typeName) {
                case 'TextAnchor': {
                    const value = CanvasRuntime.TextAnchor[name];
                    if (value === undefined)
                        throw new Error(`无效的 TextAnchor: ${name}（必须大写如 UPPER_LEFT）`);
                    return value;
                }
                case 'ExtentType': {
                    const value = CanvasRuntime.ExtentType[name];
                    if (value === undefined)
                        throw new Error(`无效的 ExtentType: ${name}（必须大写如 ABSOLUTE）`);
                    return value;
                }
                case 'FillMethodType': {
                    const value = CanvasRuntime.FillMethodType[name];
                    if (value === undefined)
                        throw new Error(`无效的 FillMethodType: ${name}（必须大写如 HORIZONTAL）`);
                    return value;
                }
                case 'LayoutType': {
                    const value = CanvasRuntime.LayoutType[name];
                    if (value === undefined)
                        throw new Error(`无效的 LayoutType: ${name}（必须大写如 GRID）`);
                    return value;
                }
                case 'UIInput.ContentType': {
                    const value = CanvasRuntime.UIInputContentType[name];
                    if (value === undefined)
                        throw new Error(`无效的 UIInputContentType: ${name}（必须大写如 STANDARD）`);
                    return value;
                }
                default:
                    throw new Error(`未知的枚举类型: ${typeName}`);
            }
        }
    }
    CanvasRuntime.CanvasEnumNameParser = CanvasEnumNameParser;
})(CanvasRuntime || (CanvasRuntime = {}));
(function (CanvasRuntime) {
    class FieldExtractor {
        static number(elem, attrName) {
            if (!elem.hasAttribute(attrName))
                return null;
            const value = elem.getAttribute(attrName);
            return Math.fround(CanvasRuntime.ValueResolver.parseNumber(value, `${elem.tagName}.${attrName}`));
        }
        static long(elem, attrName) {
            if (!elem.hasAttribute(attrName))
                return null;
            const value = CanvasRuntime.ValueResolver.parseNumber(elem.getAttribute(attrName), `${elem.tagName}.${attrName}`);
            if (!Number.isInteger(value)) {
                throw new Error(`${elem.tagName}.${attrName} 必须为 Long(整型): ${value}`);
            }
            return value;
        }
        static bool01(elem, attrName) {
            if (!elem.hasAttribute(attrName))
                return null;
            const value = elem.getAttribute(attrName);
            if (value === '1')
                return true;
            if (value === '0')
                return false;
            throw new Error(`${elem.tagName}.${attrName} 必须为 0/1: ${value}`);
        }
        static vector3(elem, attrName) {
            if (!elem.hasAttribute(attrName))
                return null;
            const value = elem.getAttribute(attrName);
            if (typeof value !== 'string') {
                throw new Error(`${elem.tagName}.${attrName} 必须为 x,y,z: ${String(value)}`);
            }
            const parts = value.split(',').map(p => p.trim()).filter(p => p.length > 0);
            if (parts.length !== 3) {
                throw new Error(`${elem.tagName}.${attrName} 必须为 x,y,z: ${value}`);
            }
            return {
                x: Math.fround(CanvasRuntime.ValueResolver.parseNumber(parts[0], `${elem.tagName}.${attrName}`)),
                y: Math.fround(CanvasRuntime.ValueResolver.parseNumber(parts[1], `${elem.tagName}.${attrName}`)),
                z: Math.fround(CanvasRuntime.ValueResolver.parseNumber(parts[2], `${elem.tagName}.${attrName}`))
            };
        }
        static color(elem, attrName) {
            if (!elem.hasAttribute(attrName))
                return null;
            const value = elem.getAttribute(attrName);
            if (!value || typeof value !== 'string') {
                throw new Error(`${elem.tagName}.${attrName} 颜色值必须为字符串`);
            }
            const v = value.trim();
            if (v.startsWith('rgba(') && v.endsWith(')')) {
                return CanvasRuntime.CanvasColorValue.parseHtmlRgbaToColor255(v, `${elem.tagName}.${attrName}`);
            }
            if (v.startsWith('palette(') && v.endsWith(')')) {
                return CanvasRuntime.CanvasColorValue.parseHtmlPaletteToColor255(v, `${elem.tagName}.${attrName}`);
            }
            throw new Error(`${elem.tagName}.${attrName} 颜色格式无效: ${v}`);
        }
        static string(elem, attrName) {
            const value = elem.getAttribute(attrName);
            if (value === null || value === '')
                return null;
            return value;
        }
        static rawString(elem, attrName) {
            if (!elem.hasAttribute(attrName))
                return null;
            return elem.getAttribute(attrName);
        }
        static stringList(elem, attrName) {
            if (!elem.hasAttribute(attrName))
                return null;
            const value = elem.getAttribute(attrName);
            if (value === null)
                return null;
            const items = value.split(',').map(part => part.trim()).filter(part => part.length > 0);
            return items;
        }
        static intInRange(elem, attrName, min, max, typeName) {
            if (!elem.hasAttribute(attrName))
                return null;
            const rawValue = elem.getAttribute(attrName);
            if (rawValue === null)
                return null;
            const enumValue = CanvasRuntime.CanvasEnumNameParser.parse(typeName, rawValue);
            if (enumValue < min || enumValue > max) {
                throw new Error(`${elem.tagName}.${attrName} 枚举 ${typeName}.${rawValue} 值 ${enumValue} 超出范围 ${min}..${max}`);
            }
            return enumValue;
        }
    }
    CanvasRuntime.FieldExtractor = FieldExtractor;
})(CanvasRuntime || (CanvasRuntime = {}));
(function (CanvasRuntime) {
    class RuntimeNodeParser {
        static ROOT_ALLOWED_ATTRS = new Set(['name', 'width', 'height']);
        static UI_COMPONENT_ALLOWED_ATTRS = new Set([
            'name', 'guid', 'pos', 'legacypos', 'size', 'parentanchor', 'anchor', 'widthextend', 'heightextend', 'rot',
            'color', 'shadowcolor', 'shadowdistance', 'outlinecolor', 'outlinedistance',
            'borderwidth', 'radius', 'fillmethod', 'fillamount', 'mask',
            'slicedpicguid', 'slicedborderlb', 'slicedborderrt', 'slicedrectlb', 'slicedrectrt',
            'cellsize', 'layoutspacing', 'verticalspacing', 'horizontalspacing',
            'childexpandwidth', 'childexpandheight', 'childalignment', 'layoutpadding',
            'text', 'clickcbname', 'presscbname', 'releasecbname',
            'fontsize', 'alignment', 'linespacing', 'lightfont', 'boolbestfit', 'characterspacing', 'fontstyle',
            'textcolor',
            'outlinewidth', 'facedilate',
            'underlayenabled', 'underlaycolor', 'underlayoffset', 'underlaysoftness',
            'glowenabled', 'glowcolor', 'glowoffset', 'glowinner', 'glowouter', 'glowpower',
            'vertexgradientenabled', 'gradienttopleft', 'gradienttopright', 'gradientbottomleft', 'gradientbottomright',
            'bevelenabled', 'specularcolor', 'lightangle', 'specularpower', 'reflectivity', 'diffuse', 'ambient',
            'bevel', 'beveloffset', 'bevelwidth', 'bevelroundness', 'bevelclamp',
            'contenttype', 'multiline',
            'fileguid', 'softmaskguid',
            'nameinbundle', 'atlasguid', 'skelguid', 'jsonguid', 'pngguids', 'animindex', 'skinindex',
            'scrollhorizontaldisabled', 'scrollverticaldisabled'
        ]);
        static isEngineManagedAttribute(attrName) {
            return attrName === 'class' ||
                attrName === 'style' ||
                attrName === 'id' ||
                attrName.startsWith('data-');
        }
        static assertNoUnexpectedAttributes(elem, allowedAttrs, tagName) {
            for (const attr of Array.from(elem.attributes)) {
                const attrName = attr.name;
                if (RuntimeNodeParser.isEngineManagedAttribute(attrName)) {
                    continue;
                }
                if (!allowedAttrs.has(attrName)) {
                    throw new Error(`${tagName} 存在未知属性: ${attrName}`);
                }
            }
        }
        static resolveTagType(elem) {
            if (!(elem instanceof Element)) {
                return null;
            }
            if (elem.matches('MechCanvas'))
                return 'Canvas';
            if (elem.matches('UIRect'))
                return 'UIRect';
            if (elem.matches('UIButton'))
                return 'UIButton';
            if (elem.matches('UILabel'))
                return 'UILabel';
            if (elem.matches('TextPro'))
                return 'TextPro';
            if (elem.matches('UIInput'))
                return 'UIInput';
            if (elem.matches('UIRawImage'))
                return 'UIRawImage';
            if (elem.matches('UISpine'))
                return 'UISpine';
            if (elem.matches('ScrollRect'))
                return 'ScrollRect';
            return null;
        }
        static createNodeByType(type, elem) {
            switch (type) {
                case 'UIRect':
                    return new CanvasRuntime.UIRectNodeClass(elem);
                case 'UIButton':
                    return new CanvasRuntime.UIButtonNodeClass(elem);
                case 'UILabel':
                    return new CanvasRuntime.UILabelNodeClass(elem);
                case 'TextPro':
                    return new CanvasRuntime.TextProNodeClass(elem);
                case 'UIInput':
                    return new CanvasRuntime.UIInputNodeClass(elem);
                case 'UIRawImage':
                    return new CanvasRuntime.UIRawImageNodeClass(elem);
                case 'UISpine':
                    return new CanvasRuntime.UISpineNodeClass(elem);
                case 'ScrollRect':
                    return new CanvasRuntime.ScrollRectNodeClass(elem);
            }
        }
        static collectDomNodeProps(elem) {
            const type = RuntimeNodeParser.resolveTagType(elem);
            if (!type) {
                throw new Error(`不支持的标签: ${elem.tagName}`);
            }
            RuntimeNodeParser.assertNoUnexpectedAttributes(elem, RuntimeNodeParser.UI_COMPONENT_ALLOWED_ATTRS, type);
            if (type === 'Canvas') {
                throw new Error('collectDomNodeProps 不支持 Canvas 根节点');
            }
            return RuntimeNodeParser.createNodeByType(type, elem);
        }
    }
    CanvasRuntime.RuntimeNodeParser = RuntimeNodeParser;
})(CanvasRuntime || (CanvasRuntime = {}));
class CanvasRenderEntry {
    static viewport = null;
    static ensureViewport() {
        if (CanvasRenderEntry.viewport && CanvasRenderEntry.viewport.parentElement) {
            return CanvasRenderEntry.viewport;
        }
        CanvasRenderEntry.viewport = document.getElementById('canvasViewport');
        if (CanvasRenderEntry.viewport) {
            return CanvasRenderEntry.viewport;
        }
        const canvasRoot = document.querySelector('MechCanvas');
        if (canvasRoot) {
            canvasRoot.id = 'canvasViewport';
            CanvasRenderEntry.viewport = canvasRoot;
            return CanvasRenderEntry.viewport;
        }
        const host = document.body !== null ? document.body : document.documentElement;
        if (!host) {
            throw new Error('无法定位预览宿主节点');
        }
        CanvasRenderEntry.viewport = document.createElement('div');
        CanvasRenderEntry.viewport.id = 'canvasViewport';
        CanvasRenderEntry.viewport.className = 'viewport';
        host.appendChild(CanvasRenderEntry.viewport);
        return CanvasRenderEntry.viewport;
    }
    static renderCanvasError(error) {
        const target = CanvasRenderEntry.ensureViewport();
        const message = document.createElement('div');
        message.classList.add('canvas-render-generated', 'canvas-error');
        message.textContent = error instanceof Error ? error.message : String(error);
        target.appendChild(message);
    }
    static buildCanvasErrorDetail(error) {
        if (!error) {
            return 'Unknown canvas preview error';
        }
        if (error instanceof Error) {
            if (error.stack) {
                return error.stack;
            }
            if (error.message) {
                return error.message;
            }
            return 'Unknown canvas preview error';
        }
        return String(error);
    }
    static reportCanvasPreviewError(stage, error, severity = 'error') {
        const message = error instanceof Error ? error.message : String(error);
        const detail = CanvasRenderEntry.buildCanvasErrorDetail(error);
        if (window.parent && window.parent !== window) {
            window.parent.postMessage({
                type: 'canvasPreviewError',
                severity,
                stage,
                message,
                detail
            }, '*');
            return;
        }
        const log = `[canvasPreviewError][${severity}][${stage}] ${message}`;
        if (severity === 'error') {
            console.error(log, detail);
            throw (error instanceof Error ? error : new Error(log));
        }
        console.warn(log, detail);
    }
}
var CanvasRuntime;
(function (CanvasRuntime) {
    class RenderDomCommon {
        static appendLogicalPath(parentLogicalPath, nodeName) {
            if (!nodeName) {
                return parentLogicalPath;
            }
            return parentLogicalPath.length > 0 ? `${parentLogicalPath}/${nodeName}` : nodeName;
        }
    }
    CanvasRuntime.RenderDomCommon = RenderDomCommon;
    class FeatureRenderBase {
    }
    CanvasRuntime.FeatureRenderBase = FeatureRenderBase;
    class FeatureFieldTableResolver {
        static createWhiteListRule(relatedFields, inferWhiteList) {
            return {
                relatedFields,
                inferWhiteList: (resolvedFields) => inferWhiteList(resolvedFields)
            };
        }
        static buildFilledFieldTable(inputValues, defaultValues, hint, whiteListRules = []) {
            const inputRecord = inputValues;
            const fullFieldTable = Object.keys(defaultValues);
            const fullFieldSet = new Set(fullFieldTable);
            if (whiteListRules.length === 0) {
                const filledFieldSet = new Set();
                for (const field of fullFieldTable) {
                    const inputValue = inputRecord[field];
                    if (inputValue !== null) {
                        filledFieldSet.add(field);
                    }
                }
                return fullFieldTable.filter(field => filledFieldSet.has(field));
            }
            const whiteListSet = new Set();
            for (const rule of whiteListRules) {
                const relatedFields = {};
                for (const field of rule.relatedFields) {
                    if (!fullFieldSet.has(field)) {
                        throw new Error(`${hint} 白名单规则输入字段不在默认值字段表中: ${field}`);
                    }
                    relatedFields[field] = inputRecord[field];
                }
                const inferredWhiteList = rule.inferWhiteList(relatedFields);
                for (const field of inferredWhiteList) {
                    if (!fullFieldSet.has(field)) {
                        throw new Error(`${hint} 白名单规则输出字段不在默认值字段表中: ${field}`);
                    }
                    whiteListSet.add(field);
                }
            }
            return fullFieldTable.filter(field => whiteListSet.has(field));
        }
        static mergeByFilledFieldTable(inputValues, defaultValues, hint, filledFieldTable) {
            const inputRecord = inputValues;
            const fullFieldTable = Object.keys(defaultValues);
            const scopedInput = {};
            const filledFieldSet = new Set(filledFieldTable);
            for (const field of fullFieldTable) {
                if (filledFieldSet.has(field)) {
                    scopedInput[field] = inputRecord[field];
                }
                else {
                    scopedInput[field] = null;
                }
            }
            return CanvasRuntime.ValueResolver.mergeFeatureFields(scopedInput, defaultValues, hint, filledFieldTable);
        }
    }
    CanvasRuntime.FeatureFieldTableResolver = FeatureFieldTableResolver;
    class LayoutFeaturePipeline {
        static collectRenderableChildElements(elem) {
            const result = [];
            for (const child of Array.from(elem.children)) {
                if (!(child instanceof Element)) {
                    continue;
                }
                if (child.classList.contains('canvas-render-generated')) {
                    continue;
                }
                const type = CanvasRuntime.RuntimeNodeParser.resolveTagType(child);
                if (type == null) {
                    throw new Error(`${elem.tagName} 包含不支持的子标签: ${child.tagName}`);
                }
                result.push(child);
            }
            return result;
        }
    }
    CanvasRuntime.LayoutFeaturePipeline = LayoutFeaturePipeline;
})(CanvasRuntime || (CanvasRuntime = {}));
var CanvasRuntime;
(function (CanvasRuntime) {
    class ImageRenderUtils {
        static CANVAS_STYLE = 'position:absolute;top:0;left:0;width:100%;height:100%;z-index:0;pointer-events:none;';
        static resolveDestinationSize(el, textureWidth, textureHeight) {
            const parsedW = parseFloat(el.style.width);
            const parsedH = parseFloat(el.style.height);
            const rect = el.getBoundingClientRect();
            return {
                width: Math.max(1, Math.round(Number.isFinite(parsedW) && parsedW > 0 ? parsedW : (rect.width > 0 ? rect.width : textureWidth))),
                height: Math.max(1, Math.round(Number.isFinite(parsedH) && parsedH > 0 ? parsedH : (rect.height > 0 ? rect.height : textureHeight)))
            };
        }
        static applyBlend(ctx, w, h, color, alphaExponent = 1) {
            const [r, g, b, a] = [color.r, color.g, color.b, color.a].map(value => Math.max(0, Math.min(255, value)) / 255);
            if (a <= 0) {
                ctx.clearRect(0, 0, w, h);
                return;
            }
            if (alphaExponent === 2.2) {
                const pixels = ctx.getImageData(0, 0, w, h);
                const opacity = Math.pow(a, alphaExponent);
                for (let index = 0; index < pixels.data.length; index += 4) {
                    const coverage = pixels.data[index + 3] / 255;
                    const scale = Math.pow(coverage, alphaExponent - 1) * opacity;
                    const alpha = Math.round(coverage * scale * 255);
                    if (alpha > 0) {
                        pixels.data[index] = Math.round(Math.round(pixels.data[index] * coverage) * r * scale) * 255 / alpha;
                        pixels.data[index + 1] = Math.round(Math.round(pixels.data[index + 1] * coverage) * g * scale) * 255 / alpha;
                        pixels.data[index + 2] = Math.round(Math.round(pixels.data[index + 2] * coverage) * b * scale) * 255 / alpha;
                    }
                    pixels.data[index + 3] = alpha;
                }
                ctx.putImageData(pixels, 0, 0);
                return;
            }
            if (r === 1 && g === 1 && b === 1 && a === 1)
                return;
            const namespace = 'http://www.w3.org/2000/svg';
            const definitions = document.createElementNS(namespace, 'svg');
            definitions.style.cssText = 'position:absolute;width:0;height:0';
            const filter = document.createElementNS(namespace, 'filter');
            filter.id = 'canvas-image-tint';
            filter.setAttribute('color-interpolation-filters', 'sRGB');
            const matrix = document.createElementNS(namespace, 'feColorMatrix');
            matrix.setAttribute('values', `${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 ${a} 0`);
            filter.append(matrix);
            definitions.append(filter);
            document.body.append(definitions);
            ctx.save();
            try {
                ctx.filter = `url(#${filter.id})`;
                ctx.globalCompositeOperation = 'copy';
                ctx.drawImage(ctx.canvas, 0, 0, w, h);
            }
            finally {
                ctx.restore();
                definitions.remove();
            }
        }
        static clearCanvas(el) {
            el.classList.remove('sliced');
            el.querySelectorAll(':scope > canvas.canvas-render-image').forEach(c => c.remove());
            const s = el.style;
            s.backgroundImage = s.backgroundBlendMode = s.backgroundSize = s.backgroundPosition = s.backgroundRepeat = '';
            s.webkitMaskImage = s.maskImage = s.webkitMaskSize = s.maskSize = s.webkitMaskPosition = s.maskPosition = '';
        }
    }
    CanvasRuntime.ImageRenderUtils = ImageRenderUtils;
})(CanvasRuntime || (CanvasRuntime = {}));
var CanvasRuntime;
(function (CanvasRuntime) {
    class 特性一_布局计算_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性一_布局计算_Renderer();
        static getInstance() {
            return 特性一_布局计算_Renderer.INSTANCE;
        }
        constructor() {
            super();
        }
        render(node, defaultvalue) {
            const hint = '特性一_布局计算';
            const includeLayoutFields = (relatedFields) => {
                const { pos, legacyPos } = relatedFields;
                if (pos !== null) {
                    return new Set(['pos', 'size', 'parentAnchor', 'anchor', 'widthExtend', 'heightExtend', 'rot']);
                }
                if (legacyPos !== null) {
                    return new Set(['legacyPos', 'size', 'parentAnchor', 'anchor', 'widthExtend', 'heightExtend', 'rot']);
                }
                return new Set(['pos', 'size', 'parentAnchor', 'anchor', 'widthExtend', 'heightExtend', 'rot']);
            };
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['pos', 'legacyPos'], includeLayoutFields)
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, filledFieldTable.includes('legacyPos') ? { ...defaultvalue, pos: null } : defaultvalue, hint, filledFieldTable);
            const { parentWidth, parentHeight } = 特性一_布局计算_Renderer.getParentSizeFromElement(node.elem);
            node.layout = 特性一_布局计算_Renderer.calculateLayoutCore(effective, node, parentWidth, parentHeight);
            node.resolvedLayoutSize = { x: node.layout.width, y: node.layout.height, z: 0 };
        }
        static getParentSizeFromElement(elem) {
            if (elem === undefined || elem.parentElement === null) {
                return { parentWidth: CANVAS_WIDTH, parentHeight: CANVAS_HEIGHT };
            }
            const parent = elem.parentElement;
            const layoutWidth = parseFloat(parent.style.width);
            const layoutHeight = parseFloat(parent.style.height);
            if (!(layoutWidth > 0) || !(layoutHeight > 0)) {
                throw new Error(`getParentSizeFromElement: ${parent.tagName} style.width/height 无效 (${layoutWidth}, ${layoutHeight})`);
            }
            return { parentWidth: layoutWidth, parentHeight: layoutHeight };
        }
        static resolvePosition(effective, node) {
            const hint = '特性一_布局计算.position';
            if (effective.pos !== null) {
                return effective.pos;
            }
            if (effective.legacyPos !== null) {
                const parentAnchor = effective.parentAnchor;
                return 特性一_布局计算_Renderer.resolveLegacyPosByParentAnchor(effective.legacyPos, parentAnchor);
            }
            throw new Error(`${hint} pos 和 legacyPos 不能同时为空`);
        }
        static resolveLegacyPosByParentAnchor(legacyPos, parentAnchor) {
            let resolvedX = legacyPos.x;
            let resolvedY = legacyPos.y;
            if (特性一_布局计算_Renderer.isRightAnchor(parentAnchor)) {
                resolvedX = -resolvedX;
            }
            if (特性一_布局计算_Renderer.isUpperAnchor(parentAnchor)) {
                resolvedY = -resolvedY;
            }
            return { x: resolvedX, y: resolvedY, z: legacyPos.z };
        }
        static calculateLayoutCore(effective, node, parentWidth, parentHeight) {
            const hint = `特性一_布局计算(${node.type}/${node.name})`;
            const pos = 特性一_布局计算_Renderer.resolvePosition(effective, node);
            const size = effective.size;
            const parentAnchor = effective.parentAnchor;
            const anchor = effective.anchor;
            const widthExtend = effective.widthExtend;
            const heightExtend = effective.heightExtend;
            const rot = effective.rot;
            const parentPivot = CanvasRuntime.CanvasRenderConstants.ANCHOR_PIVOT[parentAnchor];
            const selfPivot = CanvasRuntime.CanvasRenderConstants.ANCHOR_PIVOT[anchor];
            if (widthExtend === CanvasRuntime.ExtentType.ASPECT && heightExtend === CanvasRuntime.ExtentType.ASPECT) {
                throw new Error(`${hint} widthExtend/heightExtend 不允许同时为 Aspect`);
            }
            let width = null;
            let height = null;
            let elemLeft = null;
            let elemBottom = null;
            const computeWidthWithoutAspect = () => {
                if (widthExtend === CanvasRuntime.ExtentType.TO_EDGE) {
                    const edge = size.x;
                    const anchorMinX = parentPivot.x - selfPivot.x;
                    const anchorMaxX = parentPivot.x - selfPivot.x + 1;
                    const isRightAnchor = 特性一_布局计算_Renderer.isRightAnchor(anchor);
                    const isCenterXAnchor = 特性一_布局计算_Renderer.isCenterXAnchor(anchor);
                    let sizeDeltaX;
                    if (isCenterXAnchor) {
                        sizeDeltaX = -edge * 2;
                    }
                    else if (isRightAnchor) {
                        sizeDeltaX = -edge + pos.x;
                    }
                    else {
                        sizeDeltaX = -edge - pos.x;
                    }
                    width = (anchorMaxX - anchorMinX) * parentWidth + sizeDeltaX;
                    elemLeft = anchorMinX * parentWidth + pos.x - selfPivot.x * sizeDeltaX;
                    return;
                }
                switch (widthExtend) {
                    case CanvasRuntime.ExtentType.ABSOLUTE:
                        width = size.x;
                        break;
                    case CanvasRuntime.ExtentType.PERCENT:
                        width = size.x * parentWidth;
                        break;
                    default:
                        throw new Error(`${hint}.widthExtend 非法: ${widthExtend}`);
                }
                const anchorX = parentPivot.x * parentWidth;
                const pivotX = anchorX + pos.x;
                elemLeft = pivotX - selfPivot.x * width;
            };
            const computeHeightWithoutAspect = () => {
                if (heightExtend === CanvasRuntime.ExtentType.TO_EDGE) {
                    const edge = size.y;
                    const anchorMinY = parentPivot.y - selfPivot.y;
                    const anchorMaxY = parentPivot.y - selfPivot.y + 1;
                    const isUpperAnchor = 特性一_布局计算_Renderer.isUpperAnchor(anchor);
                    const isMiddleYAnchor = 特性一_布局计算_Renderer.isMiddleYAnchor(anchor);
                    let sizeDeltaY;
                    if (isMiddleYAnchor) {
                        sizeDeltaY = -edge * 2;
                    }
                    else if (isUpperAnchor) {
                        sizeDeltaY = -edge + pos.y;
                    }
                    else {
                        sizeDeltaY = -edge - pos.y;
                    }
                    height = (anchorMaxY - anchorMinY) * parentHeight + sizeDeltaY;
                    elemBottom = anchorMinY * parentHeight + pos.y - selfPivot.y * sizeDeltaY;
                    return;
                }
                switch (heightExtend) {
                    case CanvasRuntime.ExtentType.ABSOLUTE:
                        height = size.y;
                        break;
                    case CanvasRuntime.ExtentType.PERCENT:
                        height = size.y * parentHeight;
                        break;
                    default:
                        throw new Error(`${hint}.heightExtend 非法: ${heightExtend}`);
                }
                const anchorY = parentPivot.y * parentHeight;
                const pivotY = anchorY + pos.y;
                elemBottom = pivotY - selfPivot.y * height;
            };
            if (widthExtend === CanvasRuntime.ExtentType.ASPECT) {
                computeHeightWithoutAspect();
                const ratio = size.x;
                if (!Number.isFinite(ratio) || ratio <= 0) {
                    throw new Error(`${hint}.size.x 作为 AspectRatio 非法: ${ratio}`);
                }
                if (height === null) {
                    throw new Error(`${hint}.height 计算失败`);
                }
                width = height * ratio;
                const anchorX = parentPivot.x * parentWidth;
                const pivotX = anchorX + pos.x;
                elemLeft = pivotX - selfPivot.x * width;
            }
            else if (heightExtend === CanvasRuntime.ExtentType.ASPECT) {
                computeWidthWithoutAspect();
                const ratio = size.y;
                if (!Number.isFinite(ratio) || ratio <= 0) {
                    throw new Error(`${hint}.size.y 作为 AspectRatio 非法: ${ratio}`);
                }
                if (width === null) {
                    throw new Error(`${hint}.width 计算失败`);
                }
                height = width / ratio;
                const anchorY = parentPivot.y * parentHeight;
                const pivotY = anchorY + pos.y;
                elemBottom = pivotY - selfPivot.y * height;
            }
            else {
                computeWidthWithoutAspect();
                computeHeightWithoutAspect();
            }
            if (width === null || height === null || elemLeft === null || elemBottom === null) {
                throw new Error(`${hint} 布局计算失败: 未生成完整矩形`);
            }
            if (width <= 0 || height <= 0) {
                throw new Error(`${hint} 计算出非法尺寸: width=${width}, height=${height}`);
            }
            const elemTop = parentHeight - elemBottom - height;
            return {
                left: elemLeft,
                top: elemTop,
                width,
                height,
                rot,
                transformOriginX: selfPivot.x * 100,
                transformOriginY: (1 - selfPivot.y) * 100
            };
        }
        static isRightAnchor(anchor) {
            return anchor === CanvasRuntime.TextAnchor.UPPER_RIGHT
                || anchor === CanvasRuntime.TextAnchor.MIDDLE_RIGHT
                || anchor === CanvasRuntime.TextAnchor.LOWER_RIGHT;
        }
        static isCenterXAnchor(anchor) {
            return anchor === CanvasRuntime.TextAnchor.UPPER_CENTER
                || anchor === CanvasRuntime.TextAnchor.MIDDLE_CENTER
                || anchor === CanvasRuntime.TextAnchor.LOWER_CENTER;
        }
        static isUpperAnchor(anchor) {
            return anchor === CanvasRuntime.TextAnchor.UPPER_LEFT
                || anchor === CanvasRuntime.TextAnchor.UPPER_CENTER
                || anchor === CanvasRuntime.TextAnchor.UPPER_RIGHT;
        }
        static isMiddleYAnchor(anchor) {
            return anchor === CanvasRuntime.TextAnchor.MIDDLE_LEFT
                || anchor === CanvasRuntime.TextAnchor.MIDDLE_CENTER
                || anchor === CanvasRuntime.TextAnchor.MIDDLE_RIGHT;
        }
        static getAlignmentStyles(alignment) {
            let justifyContent;
            let textAlign;
            if (this.isCenterXAnchor(alignment)) {
                justifyContent = 'center';
                textAlign = 'center';
            }
            else if (this.isRightAnchor(alignment)) {
                justifyContent = 'flex-end';
                textAlign = 'right';
            }
            else {
                justifyContent = 'flex-start';
                textAlign = 'left';
            }
            let alignItems;
            if (this.isUpperAnchor(alignment)) {
                alignItems = 'flex-start';
            }
            else if (this.isMiddleYAnchor(alignment)) {
                alignItems = 'center';
            }
            else {
                alignItems = 'flex-end';
            }
            return { justifyContent, alignItems, textAlign };
        }
    }
    CanvasRuntime.特性一_布局计算_Renderer = 特性一_布局计算_Renderer;
})(CanvasRuntime || (CanvasRuntime = {}));
var CanvasRuntime;
(function (CanvasRuntime) {
    class NodeRenderFlow {
        static nodeLayouts = new WeakMap();
        static applyNodeIdentity(input) {
            const { elem, node, domPath } = input;
            elem.classList.add('canvas-element', node.type);
            elem.setAttribute('data-name', node.name);
            elem.setAttribute('data-type', node.type);
            elem.setAttribute('data-path', domPath);
        }
        static applyNodeLayout(input) {
            const { elem } = input;
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(input, 'layout', 'NodeRenderFlow.applyNodeLayout.layout');
            const { layout } = input;
            this.nodeLayouts.set(elem, layout);
            elem.style.position = 'absolute';
            elem.style.width = `${layout.width}px`;
            elem.style.height = `${layout.height}px`;
            elem.style.left = `${layout.left}px`;
            elem.style.top = `${layout.top}px`;
            elem.style.transformOrigin = `${layout.transformOriginX}% ${layout.transformOriginY}%`;
            elem.style.transform = `rotate(${-layout.rot}deg)`;
        }
        static canvasTransform(elem) {
            let transform = new DOMMatrix();
            for (let current = elem; current !== null; current = current.parentElement) {
                const layout = this.nodeLayouts.get(current);
                if (layout === undefined) {
                    if (current.tagName === 'MECHCANVAS') {
                        const { left, top } = current.getBoundingClientRect();
                        return new DOMMatrix().translate(left, top).multiply(transform);
                    }
                    continue;
                }
                const { left, top, width, height } = current.style;
                const pivotX = parseFloat(width) * layout.transformOriginX / 100;
                const pivotY = parseFloat(height) * layout.transformOriginY / 100;
                transform = new DOMMatrix()
                    .translate(parseFloat(left) + pivotX, parseFloat(top) + pivotY)
                    .rotate(-layout.rot)
                    .translate(-pivotX, -pivotY)
                    .multiply(transform);
            }
            throw new Error('Canvas 节点未挂载到根画布');
        }
    }
    CanvasRuntime.NodeRenderFlow = NodeRenderFlow;
    class 特性二_方框绘制_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性二_方框绘制_Renderer();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性二_方框绘制_Renderer.INSTANCE;
        }
        render(node, defaultvalue) {
            const hint = '特性二_方框绘制';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['color', 'borderWidth', 'radius', 'slicedPicGuid', 'slicedBorderLB', 'slicedBorderRT', 'slicedRectLB', 'slicedRectRT'], () => new Set(['color', 'borderWidth', 'radius', 'slicedPicGuid', 'slicedBorderLB', 'slicedBorderRT', 'slicedRectLB', 'slicedRectRT']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            const radius = Math.max(node instanceof CanvasRuntime.UIButtonNodeClass ? 1 : 0, CanvasRuntime.ValueResolver.requireNonNullValue(effective.radius, `${hint}.radius`));
            node.elem.style.borderRadius = radius > 0 ? `${radius}px` : '';
            const borderWidth = CanvasRuntime.ValueResolver.requireNonNullValue(effective.borderWidth, `${hint}.borderWidth`);
            const color = CanvasRuntime.ValueResolver.requireNonNullValue(effective.color, `${hint}.color`);
            const fill = (node instanceof CanvasRuntime.UIRectNodeClass || node instanceof CanvasRuntime.ScrollRectNodeClass) &&
                node.fillMethod !== null && node.fillMethod >= 0
                ? { method: node.fillMethod, amount: CanvasRuntime.ValueResolver.requireNonNullValue(node.fillAmount, `${hint}.fillAmount`) }
                : { method: CanvasRuntime.FillMethodType.NONE, amount: 1 };
            const { method: fillMethod, amount: fillAmount } = fill;
            const slicedPicGuid = effective.slicedPicGuid;
            const hasSlicedImage = slicedPicGuid !== null && slicedPicGuid.length > 0 && CanvasRuntime.GuidUtils.isValid(slicedPicGuid);
            if (hasSlicedImage) {
                node.elem.style.border = '';
                node.elem.style.outline = '';
                node.elem.style.outlineOffset = '';
                node.elem.style.backgroundColor = '';
                this.renderSlicedImage(node.elem, node.renderWork, effective, hint, fillMethod, fillAmount);
                return;
            }
            const el = node.elem;
            el.classList.add('has-image');
            el.style.outline = '';
            el.style.outlineOffset = '';
            el.style.backgroundColor = '';
            node.renderWork.add(() => {
                const width = parseFloat(el.style.width);
                const height = parseFloat(el.style.height);
                if (width <= 0 || height <= 0)
                    return;
                const falloff = node instanceof CanvasRuntime.UIButtonNodeClass ? 1 : 2;
                const shortSide = Math.min(width, height);
                const corner = (Math.floor(Math.max(0, Math.min(radius / shortSide, 0.5)) * 65534) / 65535) * (shortSide + falloff);
                const thickness = (borderWidth === 0 ? 0.5 : Math.max(0, Math.min(borderWidth / shortSide, 0.5))) * (shortSide + falloff);
                const expandedWidth = width + falloff;
                const expandedHeight = height + falloff;
                let translated = true;
                for (let ancestor = el; ancestor !== null; ancestor = ancestor.parentElement) {
                    const transform = getComputedStyle(ancestor).transform;
                    if (transform !== 'none') {
                        const { a, b, c, d } = new DOMMatrixReadOnly(transform);
                        if (a !== 1 || b !== 0 || c !== 0 || d !== 1) {
                            translated = false;
                            break;
                        }
                    }
                }
                const rect = el.getBoundingClientRect();
                const rasterLeft = translated ? Math.floor(rect.left - falloff / 2) - rect.left : -falloff / 2;
                const rasterTop = translated ? Math.floor(rect.top - falloff / 2) - rect.top : -falloff / 2;
                const graphic = document.createElement('canvas');
                graphic.width = Math.ceil(width + falloff / 2 - rasterLeft);
                graphic.height = Math.ceil(height + falloff / 2 - rasterTop);
                const context = graphic.getContext('2d');
                const pixels = context.createImageData(graphic.width, graphic.height);
                const layer = 特性四_遮罩_Renderer.layers.get(el);
                const stencil = layer?.masked
                    ? context.createImageData(graphic.width, graphic.height)
                    : undefined;
                for (let row = 0; row < graphic.height; row += 1) {
                    const sampleY = row + 0.5 + rasterTop + falloff / 2;
                    const nearY = Math.min(sampleY, expandedHeight - sampleY);
                    for (let column = 0; column < graphic.width; column += 1) {
                        const sampleX = column + 0.5 + rasterLeft + falloff / 2;
                        const nearX = Math.min(sampleX, expandedWidth - sampleX);
                        const edge = Math.min(nearX, nearY);
                        const distance = nearX < corner && nearY < corner
                            ? Math.min(edge, Math.max(0, corner - Math.hypot(nearX - corner, nearY - corner)))
                            : edge;
                        const coverage = Math.max(0, Math.min(1, distance / falloff, (thickness + falloff - distance) / falloff));
                        const index = (row * graphic.width + column) * 4;
                        const alpha = Math.round(color.a * coverage);
                        if (alpha > 0) {
                            const opacity = color.a / 255 * coverage;
                            pixels.data[index] = Math.round(color.r * opacity) * 255 / alpha;
                            pixels.data[index + 1] = Math.round(color.g * opacity) * 255 / alpha;
                            pixels.data[index + 2] = Math.round(color.b * opacity) * 255 / alpha;
                            pixels.data[index + 3] = alpha;
                        }
                        if (stencil && coverage > 0)
                            stencil.data[index + 3] = 255;
                    }
                }
                const raster = (target, image) => {
                    if (fillMethod < 0 || fillAmount >= 1) {
                        target.putImageData(image, 0, 0);
                        return;
                    }
                    const source = document.createElement('canvas');
                    source.width = image.width;
                    source.height = image.height;
                    source.getContext('2d').putImageData(image, 0, 0);
                    target.translate(-rasterLeft, -rasterTop);
                    特性三_填充_Renderer.clip(target, width, height, fillMethod, fillAmount);
                    target.drawImage(source, rasterLeft, rasterTop);
                };
                raster(context, pixels);
                if (layer && stencil) {
                    const coverageCanvas = document.createElement('canvas');
                    coverageCanvas.width = graphic.width;
                    coverageCanvas.height = graphic.height;
                    const coverageContext = coverageCanvas.getContext('2d');
                    raster(coverageContext, stencil);
                    特性四_遮罩_Renderer.commitCoverage(el, layer, coverageContext, graphic.width, graphic.height, color.a / 255, rasterLeft, rasterTop);
                }
                graphic.className = 'canvas-render-generated canvas-render-image';
                graphic.style.cssText = CanvasRuntime.ImageRenderUtils.CANVAS_STYLE;
                Object.assign(graphic.style, {
                    width: `${graphic.width}px`, height: `${graphic.height}px`,
                    left: `${rasterLeft}px`, top: `${rasterTop}px`,
                });
                特性六_通用阴影描边_Renderer.mountGraphic(el, graphic);
            });
        }
        renderSlicedImage(el, work, params, hint, fillMethod, fillAmount) {
            const slicedPicGuid = CanvasRuntime.ValueResolver.requireNonNullValue(params.slicedPicGuid, `${hint}.slicedPicGuid`);
            const blendColor = CanvasRuntime.ValueResolver.requireNonNullValue(params.color, `${hint}.color`);
            el.classList.add('has-image');
            const domPath = el.getAttribute('data-path');
            const imageUrl = CanvasRuntime.GuidUtils.loadImage(slicedPicGuid, domPath);
            this.clearSlicedCanvas(el);
            work.add(async () => {
                const img = await work.loadImage(imageUrl);
                let texture = img;
                const maxSize = window.CANVAS_TEXTURE_MAX_SIZES?.[slicedPicGuid];
                const longestSide = Math.max(img.width, img.height);
                if (maxSize !== undefined && maxSize < longestSide) {
                    const resized = document.createElement('canvas');
                    const shortestSide = Math.min(img.width, img.height);
                    const scaled = Math.max(1, Math.floor(Math.fround(Math.fround(maxSize * shortestSide) / longestSide)));
                    resized.width = img.width >= img.height ? maxSize : scaled;
                    resized.height = img.width >= img.height ? scaled : maxSize;
                    const resizeContext = resized.getContext('2d');
                    if (!resizeContext)
                        throw new Error('九宫格贴图缩放无法获取 2d 上下文');
                    resizeContext.drawImage(img, 0, 0, resized.width, resized.height);
                    texture = resized;
                }
                const texW = texture.width;
                const texH = texture.height;
                const destination = CanvasRuntime.ImageRenderUtils.resolveDestinationSize(el, texW, texH);
                const intDW = destination.width;
                const intDH = destination.height;
                const destW = parseFloat(el.style.width);
                const destH = parseFloat(el.style.height);
                const rectLB = CanvasRuntime.ValueResolver.requireNonNullValue(params.slicedRectLB, `${hint}.slicedRectLB`);
                const rectRT = CanvasRuntime.ValueResolver.requireNonNullValue(params.slicedRectRT, `${hint}.slicedRectRT`);
                const srcX = Math.min(rectLB.x, texW - 1);
                const bottom = Math.min(rectLB.y, texH - 1);
                const srcW = Math.min(rectRT.x - rectLB.x, texW - srcX);
                const srcH = Math.min(rectRT.y - rectLB.y, texH - bottom);
                const srcY = texH - bottom - srcH;
                const bLB = CanvasRuntime.ValueResolver.requireNonNullValue(params.slicedBorderLB, `${hint}.slicedBorderLB`);
                const bRT = CanvasRuntime.ValueResolver.requireNonNullValue(params.slicedBorderRT, `${hint}.slicedBorderRT`);
                const { x: sbL, y: sbB } = fillMethod >= 0 ? { x: 0, y: 0 } : bLB;
                const { x: sbR, y: sbT } = fillMethod >= 0 ? { x: 0, y: 0 } : bRT;
                if (Math.min(sbL, sbB, sbR, sbT) < 0)
                    throw new Error('Canvas 九宫格边距不能为负');
                let dbL = sbL, dbR = sbR, dbT = sbT, dbB = sbB;
                const totalBW = dbL + dbR, totalBH = dbT + dbB;
                if (destW < totalBW && totalBW > 0) {
                    const s = destW / totalBW;
                    dbL *= s;
                    dbR *= s;
                }
                if (destH < totalBH && totalBH > 0) {
                    const s = destH / totalBH;
                    dbT *= s;
                    dbB *= s;
                }
                const scW = srcW - sbL - sbR;
                const scH = srcH - sbT - sbB;
                const srcColX = [srcX, srcX + sbL, srcX + srcW - sbR];
                const srcColW = [sbL, scW, sbR];
                const srcRowY = [srcY, srcY + sbT, srcY + srcH - sbB];
                const srcRowH = [sbT, scH, sbB];
                const dcW = Math.max(0, destW - totalBW);
                const dcH = Math.max(0, destH - totalBH);
                const destColX = [0, dbL, dbL + dcW];
                const destColW = [dbL, dcW, dbR];
                const destRowY = [0, dbT, dbT + dcH];
                const destRowH = [dbT, dcH, dbB];
                const canvas = document.createElement('canvas');
                canvas.classList.add('canvas-render-generated', 'canvas-render-image');
                canvas.width = intDW;
                canvas.height = intDH;
                canvas.style.cssText = CanvasRuntime.ImageRenderUtils.CANVAS_STYLE;
                const ctx = canvas.getContext('2d');
                if (!ctx)
                    throw new Error('renderSlicedImage 获取 2d 上下文失败');
                ctx.save();
                ctx.scale(intDW / destW, intDH / destH);
                特性三_填充_Renderer.clip(ctx, destW, destH, fillMethod, fillAmount);
                const vertices = [];
                const uvs = [];
                const indices = [];
                for (let row = 0; row < 3; row++) {
                    for (let column = 0; column < 3; column++) {
                        const sourceWidth = srcColW[column];
                        const sourceHeight = srcRowH[row];
                        const destWidth = destColW[column];
                        const destHeight = destRowH[row];
                        if (destWidth <= 0 || destHeight <= 0)
                            continue;
                        const sourceX = srcColX[column];
                        const sourceY = srcRowY[row];
                        const left = (destColX[column] * intDW) / destW;
                        const right = ((destColX[column] + destWidth) * intDW) / destW;
                        const top = (destRowY[row] * intDH) / destH;
                        const bottom = ((destRowY[row] + destHeight) * intDH) / destH;
                        const sourceLeft = sourceX;
                        const sourceRight = sourceX + sourceWidth;
                        const sourceTop = sourceY;
                        const sourceBottom = sourceY + sourceHeight;
                        const first = vertices.length / 2;
                        vertices.push(left, top, right, top, right, bottom, left, bottom);
                        uvs.push(sourceLeft, sourceTop, sourceRight, sourceTop, sourceRight, sourceBottom, sourceLeft, sourceBottom);
                        indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
                    }
                }
                const view = document.createElement('canvas');
                const gl = view.getContext('webgl2', {
                    alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true,
                });
                if (!gl)
                    throw new Error('九宫格取样需要 WebGL2');
                gl.disable(gl.DITHER);
                const bitmap = await createImageBitmap(texture, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
                const base = new PIXI.BaseTexture(bitmap, {
                    resolution: 1,
                    alphaMode: PIXI.ALPHA_MODES.NPM,
                    mipmap: PIXI.MIPMAP_MODES.OFF,
                    scaleMode: PIXI.SCALE_MODES.NEAREST,
                });
                const image = new PIXI.Texture(base);
                const stage = new PIXI.Container();
                const renderer = new PIXI.Renderer({
                    view, context: gl, width: intDW, height: intDH,
                    antialias: false, backgroundAlpha: 0, resolution: 1, autoDensity: false,
                });
                try {
                    const geometry = new PIXI.MeshGeometry(new Float32Array(vertices), new Float32Array(uvs), new Uint16Array(indices));
                    const material = new PIXI.MeshMaterial(image, {
                        uniforms: { uSize: new Float32Array([texW, texH]) },
                        program: PIXI.Program.from(`attribute vec2 aVertexPosition;
               attribute vec2 aTextureCoord;
               uniform mat3 translationMatrix;
               uniform mat3 projectionMatrix;
               varying vec2 coordinate;
               void main() {
                 coordinate = aTextureCoord;
                 gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
               }`, `precision highp float;
               varying vec2 coordinate;
               uniform sampler2D uSampler;
               uniform vec2 uSize;
               vec4 texel(vec2 point) {
                 return floor(texture2D(uSampler, (point + 0.5) / uSize) * 255.0 + 0.5);
               }
               void main() {
                 vec2 point = coordinate - 0.5;
                 vec2 base = floor(point);
                 vec2 weight = point - base;
                 vec4 upper = mix(texel(base), texel(base + vec2(1.0, 0.0)), weight.x);
                 vec4 lower = mix(texel(base + vec2(0.0, 1.0)), texel(base + vec2(1.0, 1.0)), weight.x);
                 vec4 sampleColor = mix(upper, lower, weight.y);
                 vec4 premultiplied = vec4(sampleColor.rgb * (sampleColor.a / 255.0), sampleColor.a);
                 gl_FragColor = floor(premultiplied + 0.5) / 255.0;
               }`),
                    });
                    const mesh = new PIXI.Mesh(geometry, material);
                    mesh.state.blend = false;
                    stage.addChild(mesh);
                    renderer.render(stage);
                    ctx.drawImage(view, 0, 0, destW, destH);
                }
                finally {
                    stage.destroy({ children: true });
                    renderer.destroy(true);
                    image.destroy(true);
                    bitmap.close();
                }
                ctx.restore();
                CanvasRuntime.ImageRenderUtils.applyBlend(ctx, intDW, intDH, blendColor);
                const layer = 特性四_遮罩_Renderer.layers.get(el);
                if (layer?.masked && destW > 0 && destH > 0) {
                    特性四_遮罩_Renderer.commitCoverage(el, layer, ctx, destW, destH, 1);
                }
                特性六_通用阴影描边_Renderer.mountGraphic(el, canvas);
            });
        }
        clearSlicedCanvas(el) {
            el.classList.remove('sliced');
            el.querySelectorAll(':scope > canvas.canvas-render-image').forEach(c => c.remove());
            const s = el.style;
            s.backgroundImage = s.backgroundBlendMode = s.backgroundSize = s.backgroundPosition = s.backgroundRepeat = '';
        }
    }
    CanvasRuntime.特性二_方框绘制_Renderer = 特性二_方框绘制_Renderer;
    class 特性四_遮罩_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性四_遮罩_Renderer();
        static layers = new WeakMap();
        static meshCopies = new WeakMap();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性四_遮罩_Renderer.INSTANCE;
        }
        render(node, defaultvalue) {
            const hint = '特性四_遮罩';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['mask'], () => new Set(['mask']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            const mask = CanvasRuntime.ValueResolver.requireNonNullValue(effective.mask, `${hint}.mask`);
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            node.elem.classList.toggle('canvas-mask-enabled', mask);
        }
        static restoreChildren(elem) {
            const layer = this.layers.get(elem);
            if (layer === undefined)
                return;
            layer.content.replaceWith(...Array.from(layer.content.children));
            this.layers.delete(elem);
        }
        static applyToChildren(elem, children) {
            const masked = elem.classList.contains('canvas-mask-enabled');
            const viewport = elem.classList.contains('ScrollRect');
            if ((!masked && !viewport) || children.length === 0)
                return;
            const content = document.createElement('div');
            content.className = 'canvas-mask-content';
            if (viewport)
                content.style.overflow = 'clip';
            if (masked)
                content.style.clipPath = 'inset(50%)';
            children[0].before(content);
            content.append(...children);
            this.layers.set(elem, { content, masked });
        }
        static commitCoverage(elem, layer, context, layoutWidth, layoutHeight, opacity, originX = 0, originY = 0) {
            const { width, height } = context.canvas;
            const scaleX = width / layoutWidth;
            const scaleY = height / layoutHeight;
            const fragments = [{ x: 0, y: 0, opacity: 1 }, ...this.meshCopies.get(elem)]
                .map(fragment => ({
                x: Math.round(fragment.x * scaleX),
                y: Math.round(fragment.y * scaleY),
                opacity: fragment.opacity * opacity
            }));
            const left = Math.min(...fragments.map(fragment => fragment.x));
            const top = Math.min(...fragments.map(fragment => fragment.y));
            const right = Math.max(...fragments.map(fragment => fragment.x)) + width;
            const bottom = Math.max(...fragments.map(fragment => fragment.y)) + height;
            const pixels = context.getImageData(0, 0, width, height);
            const columns = right - left;
            const rows = bottom - top;
            const coverage = new Uint8Array(columns * rows);
            for (const fragment of fragments) {
                for (let row = 0; row < height; row++) {
                    const scan = (fragment.y - top + row) * columns + fragment.x - left;
                    for (let column = 0; column < width; column++) {
                        const sourceAlpha = pixels.data[(row * width + column) * 4 + 3];
                        if (sourceAlpha * fragment.opacity / 255 >= 0.001) {
                            coverage[scan + column] = 1;
                        }
                    }
                }
            }
            const path = [];
            for (let row = 0; row < rows; row++) {
                const y = originY + (top + row) / scaleY;
                let column = 0;
                while (column < columns) {
                    if (coverage[row * columns + column] === 0) {
                        column++;
                        continue;
                    }
                    const start = column;
                    do
                        column++;
                    while (column < columns && coverage[row * columns + column] !== 0);
                    const x = originX + (left + start) / scaleX;
                    const span = (column - start) / scaleX;
                    path.push(`M ${x} ${y} h ${span} v ${1 / scaleY} h ${-span} Z`);
                }
            }
            layer.content.style.clipPath = path.length === 0 ? 'inset(50%)' : `path("${path.join(' ')}")`;
        }
    }
    CanvasRuntime.特性四_遮罩_Renderer = 特性四_遮罩_Renderer;
    class 特性三_填充_Renderer {
        static clip(ctx, width, height, method, amount) {
            if (method < 0 || amount >= 1)
                return;
            ctx.beginPath();
            if (amount < 0.001) {
                ctx.rect(0, 0, 0, 0);
            }
            else if (method === CanvasRuntime.FillMethodType.HORIZONTAL) {
                ctx.rect(0, 0, width * amount, height);
            }
            else if (method === CanvasRuntime.FillMethodType.VERTICAL) {
                ctx.rect(0, height * (1 - amount), width, height * amount);
            }
            else {
                for (const point of CanvasRuntime.CanvasColorValue.radialFillPoints(method, amount)) {
                    ctx.lineTo(point.x * width / 100, point.y * height / 100);
                }
                ctx.closePath();
            }
            ctx.clip();
        }
    }
    CanvasRuntime.特性三_填充_Renderer = 特性三_填充_Renderer;
    class 特性五_子元素排版_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性五_子元素排版_Renderer();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性五_子元素排版_Renderer.INSTANCE;
        }
        static inferLayoutType(node) {
            if (node.cellSize !== null && node.layoutSpacing !== null) {
                return CanvasRuntime.LayoutType.GRID;
            }
            if (node.verticalSpacing !== null) {
                return CanvasRuntime.LayoutType.VERTICAL;
            }
            if (node.horizontalSpacing !== null) {
                return CanvasRuntime.LayoutType.HORIZONTAL;
            }
            return CanvasRuntime.LayoutType.NONE;
        }
        render(node, defaultvalue) {
            const hint = '特性五_子元素排版';
            const layoutType = 特性五_子元素排版_Renderer.inferLayoutType(node);
            if (layoutType === CanvasRuntime.LayoutType.NONE) {
                return;
            }
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['layoutPadding', 'childAlignment', 'childExpandWidth', 'childExpandHeight'], () => new Set(['layoutPadding', 'childAlignment', 'childExpandWidth', 'childExpandHeight'])),
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['cellSize', 'layoutSpacing'], () => layoutType === CanvasRuntime.LayoutType.GRID ? new Set(['cellSize', 'layoutSpacing']) : new Set()),
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['verticalSpacing'], () => layoutType === CanvasRuntime.LayoutType.VERTICAL ? new Set(['verticalSpacing']) : new Set()),
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['horizontalSpacing'], () => layoutType === CanvasRuntime.LayoutType.HORIZONTAL ? new Set(['horizontalSpacing']) : new Set())
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            const layoutPadding = CanvasRuntime.ValueResolver.requireNonNullValue(effective.layoutPadding, `${hint}.layoutPadding`);
            const childAlignment = CanvasRuntime.ValueResolver.requireNonNullValue(effective.childAlignment, `${hint}.childAlignment`);
            const childExpandWidth = CanvasRuntime.ValueResolver.requireNonNullValue(effective.childExpandWidth, `${hint}.childExpandWidth`);
            const childExpandHeight = CanvasRuntime.ValueResolver.requireNonNullValue(effective.childExpandHeight, `${hint}.childExpandHeight`);
            let cellSize = null;
            let layoutSpacing = null;
            let verticalSpacing = null;
            let horizontalSpacing = null;
            if (layoutType === CanvasRuntime.LayoutType.GRID) {
                cellSize = CanvasRuntime.ValueResolver.requireNonNullValue(effective.cellSize, `${hint}.cellSize`);
                layoutSpacing = CanvasRuntime.ValueResolver.requireNonNullValue(effective.layoutSpacing, `${hint}.layoutSpacing`);
            }
            else if (layoutType === CanvasRuntime.LayoutType.VERTICAL) {
                verticalSpacing = CanvasRuntime.ValueResolver.requireNonNullValue(effective.verticalSpacing, `${hint}.verticalSpacing`);
            }
            else if (layoutType === CanvasRuntime.LayoutType.HORIZONTAL) {
                horizontalSpacing = CanvasRuntime.ValueResolver.requireNonNullValue(effective.horizontalSpacing, `${hint}.horizontalSpacing`);
            }
            const element = node.elem;
            if (!element) {
                return;
            }
            node.layoutParams = {
                layoutType,
                layoutPadding,
                childAlignment,
                cellSize,
                layoutSpacing,
                verticalSpacing,
                horizontalSpacing
            };
        }
    }
    CanvasRuntime.特性五_子元素排版_Renderer = 特性五_子元素排版_Renderer;
    class 特性六_通用阴影描边_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性六_通用阴影描边_Renderer();
        static SVG_NS = 'http://www.w3.org/2000/svg';
        static nextFilterId = 0;
        graphicFilters = new WeakMap();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性六_通用阴影描边_Renderer.INSTANCE;
        }
        static mountGraphic(el, graphic) {
            this.INSTANCE.applyGraphicFilter(el, graphic);
            el.prepend(graphic);
        }
        applyGraphicFilter(el, graphic) {
            const effect = this.graphicFilters.get(el);
            if (!effect) {
                graphic.style.filter = '';
                return;
            }
            const { filter, padding } = effect;
            filter.setAttribute('width', String(graphic.width + 2 * padding));
            filter.setAttribute('height', String(graphic.height + 2 * padding));
            graphic.style.filter = `url(#${filter.id})`;
        }
        render(node, defaultvalue) {
            const hint = '特性六_通用阴影描边';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['shadowColor', 'shadewDistance', 'outlineColor', 'outlineDistance'], () => new Set(['shadowColor', 'shadewDistance', 'outlineColor', 'outlineDistance']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            const shadowColor = CanvasRuntime.ValueResolver.requireNonNullValue(effective.shadowColor, `${hint}.shadowColor`);
            const shadewDistance = CanvasRuntime.ValueResolver.requireNonNullValue(effective.shadewDistance, `${hint}.shadewDistance`);
            const outlineColor = CanvasRuntime.ValueResolver.requireNonNullValue(effective.outlineColor, `${hint}.outlineColor`);
            const outlineDistance = CanvasRuntime.ValueResolver.requireNonNullValue(effective.outlineDistance, `${hint}.outlineDistance`);
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            const el = node.elem;
            const previous = this.graphicFilters.get(el);
            if (previous) {
                previous.svg.remove();
                this.graphicFilters.delete(el);
            }
            const copies = [];
            if (shadowColor.a > 0 && (shadewDistance.x !== 0 || shadewDistance.y !== 0)) {
                copies.push({ x: shadewDistance.x, y: -shadewDistance.y, color: shadowColor });
            }
            if (outlineColor.a > 0 && outlineDistance.x !== 0) {
                const distance = outlineDistance.x;
                for (const x of [distance, -distance]) {
                    for (const y of [distance, -distance]) {
                        copies.push({ x, y, color: outlineColor });
                    }
                }
            }
            if (el.classList.contains('canvas-mask-enabled')) {
                const fragments = [];
                const clampDistance = (distance) => Math.max(-600, Math.min(600, distance));
                if (shadowColor.a > 0 && (shadewDistance.x !== 0 || shadewDistance.y !== 0)) {
                    fragments.push({
                        x: clampDistance(shadewDistance.x),
                        y: -clampDistance(shadewDistance.y),
                        opacity: shadowColor.a / 255
                    });
                }
                if (outlineColor.a > 0 && outlineDistance.x !== 0) {
                    const distance = clampDistance(outlineDistance.x);
                    const mesh = [{ x: 0, y: 0, opacity: 1 }, ...fragments];
                    for (const x of [distance, -distance]) {
                        for (const y of [distance, -distance]) {
                            for (const fragment of mesh) {
                                fragments.push({ x: fragment.x + x, y: fragment.y + y, opacity: fragment.opacity * outlineColor.a / 255 });
                            }
                        }
                    }
                }
                特性四_遮罩_Renderer.meshCopies.set(el, fragments);
            }
            if (!el.matches('.has-image, .UISpine')) {
                el.style.boxShadow = copies.map(({ x, y, color }) => `${x}px ${y}px ${CanvasRuntime.CanvasColorValue.toCss(color)}`).join(', ');
                return;
            }
            el.style.boxShadow = '';
            if (copies.length > 0) {
                const ns = 特性六_通用阴影描边_Renderer.SVG_NS;
                const svg = document.createElementNS(ns, 'svg');
                svg.classList.add('canvas-render-generated');
                svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none;';
                const filter = document.createElementNS(ns, 'filter');
                filter.id = `canvas-graphic-effects-${++特性六_通用阴影描边_Renderer.nextFilterId}`;
                filter.setAttribute('filterUnits', 'userSpaceOnUse');
                filter.setAttribute('color-interpolation-filters', 'sRGB');
                const padding = Math.ceil(Math.max(...copies.map(({ x, y }) => Math.max(Math.abs(x), Math.abs(y))))) + 1;
                filter.setAttribute('x', String(-padding));
                filter.setAttribute('y', String(-padding));
                const merge = document.createElementNS(ns, 'feMerge');
                for (const [index, { x, y, color }] of copies.reverse().entries()) {
                    const offset = document.createElementNS(ns, 'feOffset');
                    offset.setAttribute('in', 'SourceAlpha');
                    offset.setAttribute('dx', String(x));
                    offset.setAttribute('dy', String(y));
                    filter.append(offset);
                    const tint = document.createElementNS(ns, 'feColorMatrix');
                    const { r, g, b, a } = color;
                    tint.setAttribute('values', `0 0 0 0 ${r / 255} 0 0 0 0 ${g / 255} 0 0 0 0 ${b / 255} 0 0 0 ${a / 255} 0`);
                    tint.setAttribute('result', `copy${index}`);
                    filter.append(tint);
                    const layer = document.createElementNS(ns, 'feMergeNode');
                    layer.setAttribute('in', `copy${index}`);
                    merge.append(layer);
                }
                const source = document.createElementNS(ns, 'feMergeNode');
                source.setAttribute('in', 'SourceGraphic');
                merge.append(source);
                filter.append(merge);
                svg.append(filter);
                el.prepend(svg);
                this.graphicFilters.set(el, { svg, filter, padding });
            }
            const graphic = el.querySelector(':scope > .canvas-render-image, :scope > .canvas-render-spine');
            if (graphic) {
                this.applyGraphicFilter(el, graphic);
            }
        }
    }
    CanvasRuntime.特性六_通用阴影描边_Renderer = 特性六_通用阴影描边_Renderer;
    class 特性七_按钮特有_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性七_按钮特有_Renderer();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性七_按钮特有_Renderer.INSTANCE;
        }
        render(node, defaultvalue) {
            const hint = '特性七_按钮特有';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['buttonText', 'color', 'clickCBName', 'pressCBName', 'releaseCBName', 'size'], () => new Set(['buttonText', 'color', 'clickCBName', 'pressCBName', 'releaseCBName', 'size']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            const buttonText = CanvasRuntime.ValueResolver.requireNonNullValue(effective.buttonText, `${hint}.buttonText`).replaceAll('\\n', '\n');
            const textColor = CanvasRuntime.ValueResolver.requireNonNullValue(effective.color, `${hint}.color`);
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            const elem = node.elem;
            node.renderWork.add(async () => {
                const textWidth = parseFloat(elem.style.width) - 28;
                if (buttonText.trim().length === 0 || textWidth <= 0)
                    return;
                const autoFontSize = CanvasRuntime.RichTextParser.calculateBestFitFontSizeForLegacyText({
                    text: buttonText,
                    size: { x: textWidth, y: parseFloat(elem.style.height), z: 0 },
                    minFontSize: CanvasRuntime.RichTextParser.BUTTON_LEGACY_MIN_SIZE,
                    maxFontSize: CanvasRuntime.RichTextParser.BUTTON_LEGACY_MAX_SIZE,
                    lineSpacing: 1,
                    fontStyle: 0
                });
                const textSpan = document.createElement('span');
                textSpan.classList.add('canvas-render-generated', 'button-text');
                if (CanvasRuntime.RichTextParser.hasRichTextTags(buttonText)) {
                    const richTextContainer = CanvasRuntime.RichTextParser.parse(buttonText, autoFontSize, textColor, 1, false);
                    richTextContainer.style.display = 'flex';
                    richTextContainer.style.justifyContent = 'center';
                    richTextContainer.style.alignItems = 'center';
                    richTextContainer.style.width = '100%';
                    richTextContainer.style.height = '100%';
                    textSpan.appendChild(richTextContainer);
                }
                else {
                    textSpan.textContent = buttonText;
                    textSpan.style.color = CanvasRuntime.CanvasColorValue.toCss(textColor);
                    textSpan.style.fontSize = `${autoFontSize}px`;
                }
                textSpan.style.display = 'flex';
                textSpan.style.justifyContent = 'center';
                textSpan.style.alignItems = 'center';
                textSpan.style.left = '14px';
                textSpan.style.right = '14px';
                textSpan.style.height = '100%';
                textSpan.style.position = 'absolute';
                textSpan.style.top = '0';
                textSpan.style.overflow = 'hidden';
                elem.appendChild(textSpan);
            });
        }
    }
    CanvasRuntime.特性七_按钮特有_Renderer = 特性七_按钮特有_Renderer;
    class 特性八_基础文字样式_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性八_基础文字样式_Renderer();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性八_基础文字样式_Renderer.INSTANCE;
        }
        render(node, defaultvalue) {
            const hint = '特性八_基础文字样式';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['fontSize', 'textAlignment'], () => new Set(['fontSize', 'textAlignment']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            const fontSize = CanvasRuntime.ValueResolver.requireNonNullValue(effective.fontSize, `${hint}.fontSize`);
            const textAlignment = CanvasRuntime.ValueResolver.requireNonNullValue(effective.textAlignment, `${hint}.textAlignment`);
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            node.elem.style.setProperty('--canvas-font-size', `${fontSize}px`);
            node.elem.style.fontSize = `${fontSize}px`;
            const alignStyles = CanvasRuntime.特性一_布局计算_Renderer.getAlignmentStyles(textAlignment);
            node.elem.style.justifyContent = alignStyles.justifyContent;
            node.elem.style.alignItems = alignStyles.alignItems;
            node.elem.style.textAlign = alignStyles.textAlign;
        }
    }
    CanvasRuntime.特性八_基础文字样式_Renderer = 特性八_基础文字样式_Renderer;
    class 特性十_输入框专用_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性十_输入框专用_Renderer();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性十_输入框专用_Renderer.INSTANCE;
        }
        render(node, defaultvalue) {
            const hint = '特性十_输入框专用';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['multiLine', 'contentType', 'labelColor'], () => new Set(['multiLine', 'contentType', 'labelColor']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            const multiLine = CanvasRuntime.ValueResolver.requireNonNullValue(effective.multiLine, `${hint}.multiLine`);
            const contentType = CanvasRuntime.ValueResolver.requireNonNullValue(effective.contentType, `${hint}.contentType`);
            const labelColor = CanvasRuntime.ValueResolver.requireNonNullValue(effective.labelColor, `${hint}.labelColor`);
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            if (multiLine) {
                node.elem.classList.add('multiline');
            }
            node.elem.style.setProperty('--canvas-label-color', CanvasRuntime.CanvasColorValue.toCss(labelColor));
            node.elem.style.setProperty('--canvas-content-type', contentType.toString());
            const displayText = node.text;
            if (displayText !== null) {
                node.elem.textContent = displayText;
            }
        }
    }
    CanvasRuntime.特性十_输入框专用_Renderer = 特性十_输入框专用_Renderer;
    class 特性十二_常规文本框专用_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性十二_常规文本框专用_Renderer();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性十二_常规文本框专用_Renderer.INSTANCE;
        }
        render(node, defaultvalue) {
            const hint = '特性十二_常规文本框专用';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['color', 'boolBestFit', 'outlineColor', 'outlineDistance', 'outlineWidth', 'text', 'fontSize', 'lineSpacing', 'fontStyle', 'size'], () => new Set(['color', 'boolBestFit', 'outlineColor', 'outlineDistance', 'outlineWidth', 'text', 'fontSize', 'lineSpacing', 'fontStyle', 'size']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            const color = CanvasRuntime.ValueResolver.requireNonNullValue(effective.color, `${hint}.color`);
            const boolBestFit = CanvasRuntime.ValueResolver.requireNonNullValue(effective.boolBestFit, `${hint}.boolBestFit`);
            const outlineColor = CanvasRuntime.ValueResolver.requireNonNullValue(effective.outlineColor, `${hint}.outlineColor`);
            const outlineDistance = CanvasRuntime.ValueResolver.requireNonNullValue(effective.outlineDistance, `${hint}.outlineDistance`);
            const outlineWidth = CanvasRuntime.ValueResolver.requireNonNullValue(effective.outlineWidth, `${hint}.outlineWidth`);
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            const displayText = CanvasRuntime.ValueResolver.requireNonNullValue(effective.text, `${hint}.text`);
            const textExtent = { x: parseFloat(node.elem.style.width), y: parseFloat(node.elem.style.height), z: 0 };
            const lineSpacing = CanvasRuntime.ValueResolver.requireNonNullValue(effective.lineSpacing, `${hint}.lineSpacing`);
            const fontStyle = CanvasRuntime.ValueResolver.requireNonNullValue(effective.fontStyle, `${hint}.fontStyle`);
            const fontSize = boolBestFit
                ? CanvasRuntime.RichTextParser.calculateBestFitFontSizeForLegacyText({
                    text: displayText,
                    size: textExtent,
                    minFontSize: CanvasRuntime.RichTextParser.BEST_FIT_FALLBACK_MIN_SIZE,
                    maxFontSize: CanvasRuntime.RichTextParser.LEGACY_TEXT_DEFAULT_MAX_SIZE,
                    lineSpacing,
                    fontStyle
                })
                : Math.trunc(CanvasRuntime.ValueResolver.requireNonNullValue(effective.fontSize, `${hint}.fontSize`));
            if (fontSize <= 0)
                return;
            node.elem.style.setProperty('--canvas-font-size', `${fontSize}px`);
            node.elem.style.fontSize = `${fontSize}px`;
            node.elem.style.color = CanvasRuntime.CanvasColorValue.toCss(color);
            node.elem.style.textShadow = '';
            if (outlineColor.a > 0 && (outlineDistance.x !== 0 || outlineDistance.y !== 0)) {
                const { x: horizontal, y: vertical } = outlineDistance;
                const c = CanvasRuntime.CanvasColorValue.toCss(outlineColor);
                node.elem.style.textShadow = `${horizontal}px ${vertical}px 0 ${c}, ${horizontal}px ${-vertical}px 0 ${c}, ${-horizontal}px ${vertical}px 0 ${c}, ${-horizontal}px ${-vertical}px 0 ${c}`;
            }
            else if (outlineWidth > 0) {
                const TMP_SDF_RATIO = 0.1;
                const actualOutlinePx = outlineWidth * fontSize * TMP_SDF_RATIO;
                const shadow = `${actualOutlinePx}px ${actualOutlinePx}px 0 ${CanvasRuntime.CanvasColorValue.toCss(color)},
                       ${actualOutlinePx}px -${actualOutlinePx}px 0 ${CanvasRuntime.CanvasColorValue.toCss(color)},
                       -${actualOutlinePx}px ${actualOutlinePx}px 0 ${CanvasRuntime.CanvasColorValue.toCss(color)},
                       -${actualOutlinePx}px -${actualOutlinePx}px 0 ${CanvasRuntime.CanvasColorValue.toCss(color)}`;
                node.elem.style.textShadow = shadow;
            }
            const richTextContainer = CanvasRuntime.RichTextParser.parse(displayText, fontSize, color, lineSpacing, false, fontStyle);
            richTextContainer.style.display = 'block';
            richTextContainer.style.width = '100%';
            node.elem.appendChild(richTextContainer);
        }
    }
    CanvasRuntime.特性十二_常规文本框专用_Renderer = 特性十二_常规文本框专用_Renderer;
    class FourCornerGradient {
        static generateDataUrl(width, height, topLeft, topRight, bottomLeft, bottomRight) {
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(width));
            canvas.height = Math.max(1, Math.round(height));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                return '';
            }
            const w = canvas.width;
            const h = canvas.height;
            const imageData = ctx.createImageData(w, h);
            const data = imageData.data;
            for (let y = 0; y < h; y++) {
                const ty = h > 1 ? y / (h - 1) : 0;
                for (let x = 0; x < w; x++) {
                    const tx = w > 1 ? x / (w - 1) : 0;
                    const upperLeftWeight = Math.max(0, 1 - tx - ty);
                    const lowerRightWeight = Math.max(0, tx + ty - 1);
                    const upperRightWeight = tx - lowerRightWeight;
                    const lowerLeftWeight = ty - lowerRightWeight;
                    const idx = (y * w + x) * 4;
                    let channelIndex = idx;
                    for (const channel of ['r', 'g', 'b', 'a'])
                        data[channelIndex++] = topLeft[channel] * upperLeftWeight + topRight[channel] * upperRightWeight +
                            bottomLeft[channel] * lowerLeftWeight + bottomRight[channel] * lowerRightWeight;
                }
            }
            ctx.putImageData(imageData, 0, 0);
            return canvas.toDataURL();
        }
    }
    CanvasRuntime.FourCornerGradient = FourCornerGradient;
    class 特性十三_特效文本框专用_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性十三_特效文本框专用_Renderer();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性十三_特效文本框专用_Renderer.INSTANCE;
        }
        render(node, defaultvalue) {
            const hint = '特性十三_特效文本框专用';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['color', 'boolBestFit', 'outlineColor', 'outlineDistance', 'outlineWidth', 'faceDilate',
                    'gradientTopLeft', 'gradientTopRight', 'gradientBottomLeft', 'gradientBottomRight', 'vertexGradientEnabled',
                    'underlayEnabled', 'underlayColor', 'underlayOffset', 'underlaySoftness',
                    'glowEnabled', 'glowColor', 'glowOffset', 'glowInner', 'glowOuter', 'glowPower',
                    'bevelEnabled', 'bevel', 'bevelWidth', 'bevelOffset', 'bevelRoundness', 'bevelClamp',
                    'lightAngle', 'specularColor', 'specularPower', 'reflectivity', 'diffuse', 'ambient',
                    'text', 'fontSize', 'lineSpacing', 'characterSpacing', 'fontStyle', 'size'], () => new Set(['color', 'boolBestFit', 'outlineColor', 'outlineDistance', 'outlineWidth', 'faceDilate',
                    'gradientTopLeft', 'gradientTopRight', 'gradientBottomLeft', 'gradientBottomRight', 'vertexGradientEnabled',
                    'underlayEnabled', 'underlayColor', 'underlayOffset', 'underlaySoftness',
                    'glowEnabled', 'glowColor', 'glowOffset', 'glowInner', 'glowOuter', 'glowPower',
                    'bevelEnabled', 'bevel', 'bevelWidth', 'bevelOffset', 'bevelRoundness', 'bevelClamp',
                    'lightAngle', 'specularColor', 'specularPower', 'reflectivity', 'diffuse', 'ambient',
                    'text', 'fontSize', 'lineSpacing', 'characterSpacing', 'fontStyle', 'size']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            const color = CanvasRuntime.ValueResolver.requireNonNullValue(effective.color, `${hint}.color`);
            const boolBestFit = CanvasRuntime.ValueResolver.requireNonNullValue(effective.boolBestFit, `${hint}.boolBestFit`);
            const outlineColor = CanvasRuntime.ValueResolver.requireNonNullValue(effective.outlineColor, `${hint}.outlineColor`);
            const outlineDistance = CanvasRuntime.ValueResolver.requireNonNullValue(effective.outlineDistance, `${hint}.outlineDistance`);
            const outlineWidth = CanvasRuntime.ValueResolver.requireNonNullValue(effective.outlineWidth, `${hint}.outlineWidth`);
            const faceDilate = CanvasRuntime.ValueResolver.requireNonNullValue(effective.faceDilate, `${hint}.faceDilate`);
            const vertexGradientEnabled = CanvasRuntime.ValueResolver.requireNonNullValue(effective.vertexGradientEnabled, `${hint}.vertexGradientEnabled`);
            const glowEnabled = CanvasRuntime.ValueResolver.requireNonNullValue(effective.glowEnabled, `${hint}.glowEnabled`);
            const underlayEnabled = CanvasRuntime.ValueResolver.requireNonNullValue(effective.underlayEnabled, `${hint}.underlayEnabled`);
            const bevelEnabled = CanvasRuntime.ValueResolver.requireNonNullValue(effective.bevelEnabled, `${hint}.bevelEnabled`);
            const displayText = CanvasRuntime.ValueResolver.requireNonNullValue(effective.text, `${hint}.text`);
            const textExtent = { x: parseFloat(node.elem.style.width), y: parseFloat(node.elem.style.height), z: 0 };
            const lineSpacing = CanvasRuntime.ValueResolver.requireNonNullValue(effective.lineSpacing, `${hint}.lineSpacing`);
            const characterSpacing = CanvasRuntime.ValueResolver.requireNonNullValue(effective.characterSpacing, `${hint}.characterSpacing`);
            const fontStyle = CanvasRuntime.ValueResolver.requireNonNullValue(effective.fontStyle, `${hint}.fontStyle`);
            const fontSize = boolBestFit
                ? CanvasRuntime.RichTextParser.calculateBestFitFontSizeForTextPro({
                    text: displayText,
                    size: textExtent,
                    minFontSize: CanvasRuntime.RichTextParser.BEST_FIT_FALLBACK_MIN_SIZE,
                    maxFontSize: CanvasRuntime.RichTextParser.TEXTPRO_DEFAULT_MAX_SIZE,
                    lineSpacing,
                    characterSpacing,
                    fontStyle
                })
                : CanvasRuntime.ValueResolver.requireNonNullValue(effective.fontSize, `${hint}.fontSize`);
            if (fontSize <= 0)
                return;
            node.elem.style.setProperty('--canvas-font-size', `${fontSize}px`);
            node.elem.style.fontSize = `${fontSize}px`;
            node.elem.style.textShadow = '';
            node.elem.style.webkitTextStroke = '';
            node.elem.style.paintOrder = '';
            node.elem.style.backgroundImage = '';
            node.elem.style.webkitBackgroundClip = '';
            node.elem.style.webkitTextFillColor = '';
            node.elem.classList.remove('text-pro', 'text-underlay', 'text-bevel');
            node.elem.style.color = CanvasRuntime.CanvasColorValue.toCss(color);
            if (fontStyle !== 0) {
                if ((fontStyle & 1) !== 0) {
                    node.elem.style.fontWeight = 'bold';
                }
                if ((fontStyle & 2) !== 0) {
                    node.elem.style.fontStyle = 'italic';
                }
                const decorations = [];
                if ((fontStyle & 4) !== 0) {
                    decorations.push('underline');
                }
                if ((fontStyle & 64) !== 0) {
                    decorations.push('line-through');
                }
                if (decorations.length > 0) {
                    node.elem.style.textDecoration = decorations.join(' ');
                }
            }
            const TMP_SDF_RATIO = 0.1;
            const sdfUnit = fontSize * TMP_SDF_RATIO;
            const dilatePx = Math.max(0, faceDilate) * sdfUnit;
            const outlineDistanceX = outlineDistance.x;
            const outlinePx = outlineDistanceX !== 0 ? Math.abs(outlineDistanceX) * sdfUnit : outlineWidth * sdfUnit;
            node.elem.classList.add('text-pro');
            if (outlinePx > 0) {
                const totalStrokePx = dilatePx + outlinePx;
                node.elem.style.webkitTextStroke = `${totalStrokePx}px ${CanvasRuntime.CanvasColorValue.toCss(outlineColor)}`;
                node.elem.style.paintOrder = 'stroke fill';
            }
            else if (dilatePx > 0) {
                node.elem.style.webkitTextStroke = `${dilatePx}px ${CanvasRuntime.CanvasColorValue.toCss(color)}`;
                node.elem.style.paintOrder = 'stroke fill';
            }
            const textShadows = [];
            if (vertexGradientEnabled) {
                const tl = CanvasRuntime.ValueResolver.requireNonNullValue(effective.gradientTopLeft, `${hint}.gradientTopLeft`);
                const tr = CanvasRuntime.ValueResolver.requireNonNullValue(effective.gradientTopRight, `${hint}.gradientTopRight`);
                const bl = CanvasRuntime.ValueResolver.requireNonNullValue(effective.gradientBottomLeft, `${hint}.gradientBottomLeft`);
                const br = CanvasRuntime.ValueResolver.requireNonNullValue(effective.gradientBottomRight, `${hint}.gradientBottomRight`);
                const elem = node.elem;
                const work = node.renderWork;
                work.add(async () => {
                    const gradientUrl = FourCornerGradient.generateDataUrl(128, 128, tl, tr, bl, br);
                    await work.loadImage(gradientUrl);
                    const segmenter = new Intl.Segmenter();
                    for (const run of Array.from(elem.querySelectorAll('.canvas-render-text > span'))) {
                        const glyphs = [];
                        for (const { segment } of segmenter.segment(run.innerText)) {
                            const glyph = document.createElement('span');
                            glyph.textContent = segment;
                            glyph.style.backgroundImage = `url(${gradientUrl})`;
                            glyph.style.backgroundSize = '100% 100%';
                            glyph.style.webkitBackgroundClip = 'text';
                            glyph.style.webkitTextFillColor = 'transparent';
                            glyphs.push(glyph);
                        }
                        run.replaceChildren(...glyphs);
                    }
                });
            }
            if (glowEnabled) {
                const glowColor = CanvasRuntime.CanvasColorValue.toCss(CanvasRuntime.ValueResolver.requireNonNullValue(effective.glowColor, `${hint}.glowColor`));
                const glowOffset = CanvasRuntime.ValueResolver.requireNonNullValue(effective.glowOffset, `${hint}.glowOffset`);
                const glowOuter = CanvasRuntime.ValueResolver.requireNonNullValue(effective.glowOuter, `${hint}.glowOuter`);
                const blurRadius = glowOuter * fontSize * 0.1;
                const offsetX = glowOffset * fontSize * 0.1;
                textShadows.push(`${offsetX}px ${offsetX}px ${blurRadius}px ${glowColor}`);
            }
            if (underlayEnabled) {
                node.elem.classList.add('text-underlay');
                const underlayColor = CanvasRuntime.CanvasColorValue.toCss(CanvasRuntime.ValueResolver.requireNonNullValue(effective.underlayColor, `${hint}.underlayColor`));
                const underlayOffset = CanvasRuntime.ValueResolver.requireNonNullValue(effective.underlayOffset, `${hint}.underlayOffset`);
                const underlaySoftness = CanvasRuntime.ValueResolver.requireNonNullValue(effective.underlaySoftness, `${hint}.underlaySoftness`);
                node.elem.style.setProperty('--canvas-underlay-color', underlayColor);
                const offsetX = underlayOffset.x * fontSize * 0.1;
                const offsetY = -underlayOffset.y * fontSize * 0.1;
                const blur = underlaySoftness * fontSize * 0.1;
                textShadows.push(`${offsetX}px ${offsetY}px ${blur}px ${underlayColor}`);
            }
            if (textShadows.length > 0) {
                node.elem.style.textShadow = textShadows.join(', ');
            }
            if (bevelEnabled) {
                node.elem.classList.add('text-bevel');
                const bevel = CanvasRuntime.ValueResolver.requireNonNullValue(effective.bevel, `${hint}.bevel`);
                const bevelWidth = CanvasRuntime.ValueResolver.requireNonNullValue(effective.bevelWidth, `${hint}.bevelWidth`);
                const lightAngle = CanvasRuntime.ValueResolver.requireNonNullValue(effective.lightAngle, `${hint}.lightAngle`);
                const specularColor = CanvasRuntime.CanvasColorValue.toCss(CanvasRuntime.ValueResolver.requireNonNullValue(effective.specularColor, `${hint}.specularColor`));
                node.elem.style.setProperty('--canvas-bevel', String(bevel));
                node.elem.style.setProperty('--canvas-bevel-width', String(bevelWidth));
                node.elem.style.setProperty('--canvas-light-angle', `${lightAngle}rad`);
                node.elem.style.setProperty('--canvas-specular-color', specularColor);
            }
            const richTextContainer = CanvasRuntime.RichTextParser.parse(displayText, fontSize, color, lineSpacing, true, fontStyle, characterSpacing);
            richTextContainer.style.display = 'block';
            richTextContainer.style.width = '100%';
            node.elem.appendChild(richTextContainer);
        }
    }
    CanvasRuntime.特性十三_特效文本框专用_Renderer = 特性十三_特效文本框专用_Renderer;
    class 特性十四_原始图片_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性十四_原始图片_Renderer();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性十四_原始图片_Renderer.INSTANCE;
        }
        render(node, defaultvalue) {
            const hint = '特性十四_原始图片';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['color', 'fileGuid', 'softMaskGuid'], () => new Set(['color', 'fileGuid', 'softMaskGuid']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            const color = CanvasRuntime.ValueResolver.requireNonNullValue(effective.color, `${hint}.color`);
            const fileGuid = CanvasRuntime.ValueResolver.requireNonNullValue(effective.fileGuid, `${hint}.fileGuid`);
            const softMaskGuid = effective.softMaskGuid;
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            const el = node.elem;
            el.classList.add('has-image');
            CanvasRuntime.ImageRenderUtils.clearCanvas(el);
            if (!fileGuid || fileGuid.length === 0 || !CanvasRuntime.GuidUtils.isValid(fileGuid)) {
                const size = CanvasRuntime.ImageRenderUtils.resolveDestinationSize(el, 1, 1);
                const canvas = document.createElement('canvas');
                canvas.classList.add('canvas-render-generated', 'canvas-render-image');
                canvas.width = size.width;
                canvas.height = size.height;
                canvas.style.cssText = CanvasRuntime.ImageRenderUtils.CANVAS_STYLE;
                const ctx = canvas.getContext('2d');
                if (!ctx)
                    throw new Error('特性十四_原始图片 获取 2d 上下文失败');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, size.width, size.height);
                CanvasRuntime.ImageRenderUtils.applyBlend(ctx, size.width, size.height, color, 2.2);
                特性六_通用阴影描边_Renderer.mountGraphic(el, canvas);
                return;
            }
            const domPath = el.getAttribute('data-path');
            const imageUrl = CanvasRuntime.GuidUtils.loadImage(fileGuid, domPath);
            const maskUrl = softMaskGuid ? CanvasRuntime.GuidUtils.loadImage(softMaskGuid, domPath) : null;
            const work = node.renderWork;
            work.add(async () => {
                const [img] = await Promise.all([
                    work.loadImage(imageUrl),
                    maskUrl === null ? null : work.loadImage(maskUrl)
                ]);
                const texW = img.naturalWidth;
                const texH = img.naturalHeight;
                const { width: intDW, height: intDH } = CanvasRuntime.ImageRenderUtils.resolveDestinationSize(el, texW, texH);
                const canvas = document.createElement('canvas');
                canvas.classList.add('canvas-render-generated', 'canvas-render-image');
                canvas.width = intDW;
                canvas.height = intDH;
                canvas.style.cssText = CanvasRuntime.ImageRenderUtils.CANVAS_STYLE;
                const ctx = canvas.getContext('2d');
                if (!ctx)
                    throw new Error('特性十四_原始图片 获取 2d 上下文失败');
                ctx.drawImage(img, 0, 0, texW, texH, 0, 0, intDW, intDH);
                CanvasRuntime.ImageRenderUtils.applyBlend(ctx, intDW, intDH, color, maskUrl === null ? 2.2 : 1);
                if (maskUrl !== null) {
                    el.style.maskImage = `url("${maskUrl}")`;
                    el.style.maskSize = '100% 100%';
                    el.style.maskPosition = 'center';
                }
                特性六_通用阴影描边_Renderer.mountGraphic(el, canvas);
            });
        }
    }
    CanvasRuntime.特性十四_原始图片_Renderer = 特性十四_原始图片_Renderer;
    class 特性十五_Spine动画_Renderer extends CanvasRuntime.FeatureRenderBase {
        static INSTANCE = new 特性十五_Spine动画_Renderer();
        constructor() {
            super();
        }
        static getInstance() {
            return 特性十五_Spine动画_Renderer.INSTANCE;
        }
        render(node, defaultvalue) {
            const hint = '特性十五_Spine动画';
            const whiteListRules = [
                CanvasRuntime.FeatureFieldTableResolver.createWhiteListRule(['atlasGuid', 'skelGuid', 'jsonGuid', 'pngGuids', 'animIndex', 'skinIndex'], () => new Set(['atlasGuid', 'skelGuid', 'jsonGuid', 'pngGuids', 'animIndex', 'skinIndex']))
            ];
            const filledFieldTable = CanvasRuntime.FeatureFieldTableResolver.buildFilledFieldTable(node, defaultvalue, hint, whiteListRules);
            const effective = CanvasRuntime.FeatureFieldTableResolver.mergeByFilledFieldTable(node, defaultvalue, hint, filledFieldTable);
            const atlasGuid = CanvasRuntime.ValueResolver.requireNonNullValue(effective.atlasGuid, `${hint}.atlasGuid`);
            const skelGuid = CanvasRuntime.ValueResolver.requireNonNullValue(effective.skelGuid, `${hint}.skelGuid`);
            const jsonGuid = CanvasRuntime.ValueResolver.requireNonNullValue(effective.jsonGuid, `${hint}.jsonGuid`);
            const animIndex = CanvasRuntime.ValueResolver.requireNonNullValue(effective.animIndex, `${hint}.animIndex`);
            const skinIndex = CanvasRuntime.ValueResolver.requireNonNullValue(effective.skinIndex, `${hint}.skinIndex`);
            const pngGuids = CanvasRuntime.ValueResolver.requireNonNullValue(effective.pngGuids, `${hint}.pngGuids`);
            CanvasRuntime.ValueResolver.requireAssignedRuntimeField(node, 'elem', `${hint}.elem`);
            const el = node.elem;
            const layout = CanvasRuntime.ValueResolver.requireAssignedRuntimeValue(node.layout, `${hint}.layout`);
            const domPath = el.getAttribute('data-path');
            for (const child of Array.from(el.children)) {
                if (child instanceof HTMLElement && child.classList.contains('canvas-render-spine')) {
                    child.remove();
                }
            }
            CanvasRuntime.ImageRenderUtils.clearCanvas(el);
            if (node.nameInBundle !== null || atlasGuid.length === 0) {
                return;
            }
            const work = node.renderWork;
            const readResource = async (guid) => {
                const response = await fetch(CanvasRuntime.GuidUtils.loadSpineResource(guid, domPath));
                if (!response.ok)
                    throw new Error(`Spine 资源读取失败: ${guid} (HTTP ${response.status})`);
                return response;
            };
            work.add(async () => {
                const [atlasText, skeletonBytes, pages] = await Promise.all([
                    readResource(atlasGuid).then(response => response.text()),
                    readResource(jsonGuid.length > 0 ? jsonGuid : skelGuid).then(response => response.arrayBuffer()),
                    Promise.all(pngGuids.map(guid => readResource(guid).then(response => response.blob())))
                ]);
                const textures = [];
                const pageImages = [];
                let stage;
                let renderer;
                try {
                    for (const page of pages) {
                        pageImages.push(await createImageBitmap(page, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
                    }
                    const atlas = await new Promise((resolve, reject) => {
                        new PIXI.spine.TextureAtlas(atlasText, (pageName, done) => {
                            const image = pageImages[textures.length];
                            if (image === undefined)
                                throw new Error(`Spine 图集缺少对应贴图: ${pageName}`);
                            const texture = new PIXI.BaseTexture(image, { resolution: 1, alphaMode: PIXI.ALPHA_MODES.NPM });
                            textures.push(texture);
                            done(texture);
                        }, (loadedAtlas) => {
                            if (loadedAtlas === null)
                                reject(new Error(`Spine 图集解析失败: ${atlasGuid}`));
                            else
                                resolve(loadedAtlas);
                        });
                    });
                    if (textures.length !== pageImages.length) {
                        throw new Error(`Spine 图集贴图数量不符: ${atlasGuid}`);
                    }
                    const attachmentLoader = new PIXI.spine.AtlasAttachmentLoader(atlas);
                    let skeletonData;
                    if (jsonGuid.length > 0) {
                        const skeletonJson = new PIXI.spine.SkeletonJson(attachmentLoader);
                        skeletonJson.scale = 1;
                        skeletonData = skeletonJson.readSkeletonData(new TextDecoder().decode(skeletonBytes));
                    }
                    else {
                        const skeletonBinary = new PIXI.spine.SkeletonBinary(attachmentLoader);
                        skeletonBinary.scale = 1;
                        skeletonData = skeletonBinary.readSkeletonData(new Uint8Array(skeletonBytes));
                    }
                    stage = new PIXI.Container();
                    const spine = new PIXI.spine.Spine(skeletonData);
                    stage.addChild(spine);
                    spine.autoUpdate = false;
                    const skins = skeletonData.skins;
                    if (skins.length > 0) {
                        const clampedSkinIndex = Math.max(0, Math.min(skins.length - 1, skinIndex));
                        spine.skeleton.setSkin(skins[clampedSkinIndex]);
                        spine.skeleton.setSlotsToSetupPose();
                    }
                    const animations = skeletonData.animations ?? [];
                    if (animations.length > 0) {
                        const clampedAnimIndex = Math.max(0, Math.min(animations.length - 1, animIndex));
                        spine.state.setAnimation(0, animations[clampedAnimIndex].name, true);
                    }
                    spine.update(0);
                    const skeletonHeight = typeof skeletonData.height === 'number' && skeletonData.height > 0
                        ? skeletonData.height
                        : 200;
                    const width = parseFloat(el.style.width);
                    const height = parseFloat(el.style.height);
                    const scale = height / skeletonHeight;
                    const pivotX = width * layout.transformOriginX / 100;
                    const pivotY = height * layout.transformOriginY / 100;
                    const nodeTransform = NodeRenderFlow.canvasTransform(el);
                    const box = el.getBoundingClientRect();
                    const computed = getComputedStyle(el);
                    const boxWidth = parseFloat(computed.width);
                    const boxHeight = parseFloat(computed.height);
                    const { a, b, c, d } = nodeTransform;
                    const actualLeft = box.left - Math.min(0, a * boxWidth) - Math.min(0, c * boxHeight);
                    const actualTop = box.top - Math.min(0, b * boxWidth) - Math.min(0, d * boxHeight);
                    const toLocalAxes = new DOMMatrix([a, b, c, d, 0, 0]).inverse();
                    const exact = toLocalAxes.transformPoint(new DOMPoint(nodeTransform.e, nodeTransform.f));
                    const actual = toLocalAxes.transformPoint(new DOMPoint(actualLeft, actualTop));
                    const bounds = spine.getLocalBounds();
                    const spineX = exact.x + pivotX;
                    const spineY = exact.y + pivotY;
                    const rasterLeft = Math.floor(spineX + bounds.x * scale);
                    const rasterTop = Math.floor(spineY + bounds.y * scale);
                    const frameWidth = Math.ceil(spineX + (bounds.x + bounds.width) * scale) - rasterLeft;
                    const frameHeight = Math.ceil(spineY + (bounds.y + bounds.height) * scale) - rasterTop;
                    spine.scale.set(scale, scale);
                    spine.x = spineX - rasterLeft;
                    spine.y = spineY - rasterTop;
                    const view = document.createElement('canvas');
                    const context = view.getContext('webgl2', {
                        alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true
                    });
                    const attributes = context?.getContextAttributes();
                    if (!context || !attributes || attributes.antialias || !attributes.preserveDrawingBuffer) {
                        throw new Error('Spine 需要关闭多重采样并保留绘图缓冲区的 WebGL2');
                    }
                    context.disable(context.DITHER);
                    renderer = new PIXI.Renderer({
                        view,
                        context,
                        width: Math.max(1, frameWidth),
                        height: Math.max(1, frameHeight),
                        antialias: false,
                        backgroundAlpha: 0,
                        resolution: 1,
                        autoDensity: true
                    });
                    renderer.render(stage);
                    context.finish();
                    if (context.isContextLost())
                        throw new Error('Spine WebGL2 上下文丢失');
                    const frame = document.createElement('canvas');
                    frame.width = view.width;
                    frame.height = view.height;
                    const pixels = frame.getContext('2d');
                    if (!pixels)
                        throw new Error('Spine 首帧需要 Canvas 2D');
                    pixels.drawImage(view, 0, 0);
                    frame.classList.add('canvas-render-generated', 'canvas-render-spine');
                    frame.style.position = 'absolute';
                    frame.style.left = `${rasterLeft - actual.x}px`;
                    frame.style.top = `${rasterTop - actual.y}px`;
                    frame.style.pointerEvents = 'none';
                    特性六_通用阴影描边_Renderer.mountGraphic(el, frame);
                }
                finally {
                    stage?.destroy({ children: true });
                    renderer?.destroy(true);
                    textures.forEach(texture => texture.destroy());
                    pageImages.forEach(image => image.close());
                }
            });
        }
    }
    CanvasRuntime.特性十五_Spine动画_Renderer = 特性十五_Spine动画_Renderer;
    class CanvasRenderPipeline {
        static applyLegacyLabelVisibility(ctx) {
            const { elem, node } = ctx;
            if (node.type !== 'UILabel') {
                return;
            }
            const layout = CanvasRuntime.ValueResolver.requireAssignedRuntimeValue(ctx.layout, 'CanvasRenderPipeline.applyLegacyLabelVisibility.layout');
            elem.removeAttribute('data-text-hidden-by-font-size');
            elem.removeAttribute('data-text-visible-lines');
            elem.style.overflow = 'hidden';
            const richTextContainer = elem.querySelector(':scope > .canvas-render-text');
            if (!(richTextContainer instanceof HTMLElement)) {
                return;
            }
            const rawLineHeight = richTextContainer.style.lineHeight;
            const lineHeightPx = Number.parseFloat(rawLineHeight);
            if (!Number.isFinite(lineHeightPx) || lineHeightPx <= 0) {
                throw new Error(`UILabel 行高无效: ${rawLineHeight}`);
            }
            const visibleLineCount = Math.floor(layout.height / lineHeightPx);
            elem.setAttribute('data-text-visible-lines', `${Math.max(0, visibleLineCount)}`);
            if (visibleLineCount <= 0) {
                richTextContainer.style.maxHeight = '0px';
                richTextContainer.style.overflow = 'hidden';
                elem.setAttribute('data-text-hidden-by-font-size', '1');
                return;
            }
            richTextContainer.style.maxHeight = `${lineHeightPx * visibleLineCount}px`;
            richTextContainer.style.overflow = 'hidden';
        }
        static relayoutChildren(ctx, childElements) {
            const layoutParams = ctx.node.layoutParams;
            if (layoutParams === null) {
                return;
            }
            const childHTMLElements = childElements.filter(c => c instanceof HTMLElement);
            if (childHTMLElements.length === 0) {
                return;
            }
            const { layoutType, layoutPadding: padding, childAlignment } = layoutParams;
            const paddingX = Math.trunc(padding.x);
            const paddingY = Math.trunc(padding.y);
            const parentWidth = ctx.layout.width;
            const parentHeight = ctx.layout.height;
            const availableWidth = parentWidth - paddingX * 2;
            const availableHeight = parentHeight - paddingY * 2;
            const alignOffsetX = CanvasRenderPipeline.getAlignmentOffsetX(childAlignment);
            const alignOffsetY = CanvasRenderPipeline.getAlignmentOffsetY(childAlignment);
            if (layoutType === CanvasRuntime.LayoutType.GRID) {
                const cellW = layoutParams.cellSize.x;
                const cellH = layoutParams.cellSize.y;
                const spacingX = layoutParams.layoutSpacing.x;
                const spacingY = layoutParams.layoutSpacing.y;
                const columns = Math.min(childHTMLElements.length, Math.max(1, Math.floor((availableWidth + spacingX + 0.001) / (cellW + spacingX))));
                const totalRows = Math.ceil(childHTMLElements.length / columns);
                const contentWidth = columns * cellW + (columns - 1) * spacingX;
                const contentHeight = totalRows * cellH + (totalRows - 1) * spacingY;
                const startX = paddingX + (availableWidth - contentWidth) * alignOffsetX;
                const startY = paddingY + (availableHeight - contentHeight) * alignOffsetY;
                const isLowerAlignment = childAlignment === CanvasRuntime.TextAnchor.LOWER_LEFT
                    || childAlignment === CanvasRuntime.TextAnchor.LOWER_CENTER
                    || childAlignment === CanvasRuntime.TextAnchor.LOWER_RIGHT;
                childHTMLElements.forEach((child, index) => {
                    const col = index % columns;
                    const row = Math.floor(index / columns);
                    const effectiveRow = isLowerAlignment ? (totalRows - 1 - row) : row;
                    child.style.left = `${startX + col * (cellW + spacingX)}px`;
                    child.style.top = `${startY + effectiveRow * (cellH + spacingY)}px`;
                    child.style.width = `${cellW}px`;
                    child.style.height = `${cellH}px`;
                });
            }
            else if (layoutType === CanvasRuntime.LayoutType.VERTICAL) {
                const spacingY = layoutParams.verticalSpacing;
                const childHeights = childHTMLElements.map(child => parseFloat(child.style.height));
                let contentHeight = 0;
                childHeights.forEach((h, i) => {
                    contentHeight += h;
                    if (i < childHeights.length - 1)
                        contentHeight += spacingY;
                });
                const startY = paddingY + (availableHeight - contentHeight) * alignOffsetY;
                let currentY = startY;
                childHTMLElements.forEach((child, index) => {
                    const childWidth = parseFloat(child.style.width);
                    const childLeft = paddingX + (availableWidth - childWidth) * alignOffsetX;
                    child.style.left = `${childLeft}px`;
                    child.style.top = `${currentY}px`;
                    currentY += childHeights[index] + spacingY;
                });
            }
            else if (layoutType === CanvasRuntime.LayoutType.HORIZONTAL) {
                const spacingX = layoutParams.horizontalSpacing;
                const childWidths = childHTMLElements.map(child => parseFloat(child.style.width));
                let contentWidth = 0;
                childWidths.forEach((w, i) => {
                    contentWidth += w;
                    if (i < childWidths.length - 1)
                        contentWidth += spacingX;
                });
                const startX = paddingX + (availableWidth - contentWidth) * alignOffsetX;
                let currentX = startX;
                childHTMLElements.forEach((child, index) => {
                    const childHeight = parseFloat(child.style.height);
                    const childTop = paddingY + (availableHeight - childHeight) * alignOffsetY;
                    child.style.left = `${currentX}px`;
                    child.style.top = `${childTop}px`;
                    currentX += childWidths[index] + spacingX;
                });
            }
        }
        static getAlignmentOffsetX(alignment) {
            const col = alignment % 3;
            return col * 0.5;
        }
        static getAlignmentOffsetY(alignment) {
            const row = Math.floor(alignment / 3);
            return row * 0.5;
        }
        static renderChildElements(ctx, childElements, work) {
            const { domPath, domLogicalPath } = ctx;
            const renderDescendants = childElements.map((childElem, index) => {
                const childPath = `${domPath}.${index}`;
                const childLogicalPath = CanvasRuntime.RenderDomCommon.appendLogicalPath(domLogicalPath, childElem.getAttribute('name'));
                return CanvasRenderPipeline.renderDomElement(childElem, work, childPath, childLogicalPath);
            });
            CanvasRenderPipeline.relayoutChildren(ctx, childElements);
            for (const render of renderDescendants)
                render();
        }
        static renderDomElement(elem, work, path, logicalPath) {
            if (!(elem instanceof HTMLElement)) {
                throw new Error('renderDomElement 目标必须为 HTMLElement');
            }
            特性四_遮罩_Renderer.restoreChildren(elem);
            const node = CanvasRuntime.RuntimeNodeParser.collectDomNodeProps(elem);
            node.elem = elem;
            node.renderWork = work;
            const ctx = {
                elem,
                node,
                layout: node.layout,
                domPath: path,
                domLogicalPath: logicalPath
            };
            NodeRenderFlow.applyNodeIdentity(ctx);
            const renderText = node.render();
            ctx.layout = node.layout;
            NodeRenderFlow.applyNodeLayout(ctx);
            return () => {
                const { left, top, width, height } = elem.style;
                ctx.layout = {
                    ...CanvasRuntime.ValueResolver.requireAssignedRuntimeValue(node.layout, 'CanvasRenderPipeline.layout'),
                    left: parseFloat(left), top: parseFloat(top),
                    width: parseFloat(width), height: parseFloat(height)
                };
                renderText?.();
                CanvasRenderPipeline.applyLegacyLabelVisibility(ctx);
                const childElements = CanvasRuntime.LayoutFeaturePipeline.collectRenderableChildElements(elem);
                CanvasRenderPipeline.renderChildElements(ctx, childElements, work);
                特性四_遮罩_Renderer.applyToChildren(elem, childElements);
            };
        }
        static renderCanvasFromDom(work) {
            const rootElem = document.querySelector('MechCanvas');
            if (!rootElem) {
                throw new Error('HTML 缺少 MechCanvas');
            }
            CanvasRuntime.RuntimeNodeParser.assertNoUnexpectedAttributes(rootElem, CanvasRuntime.RuntimeNodeParser.ROOT_ALLOWED_ATTRS, 'MechCanvas');
            const widthAttr = rootElem.getAttribute('width');
            const heightAttr = rootElem.getAttribute('height');
            if (widthAttr === null || heightAttr === null) {
                throw new Error('Canvas 缺少 width/height');
            }
            const width = CanvasRuntime.ValueResolver.parseNumber(widthAttr, 'Canvas.width');
            const height = CanvasRuntime.ValueResolver.parseNumber(heightAttr, 'Canvas.height');
            CANVAS_WIDTH = width;
            CANVAS_HEIGHT = height;
            rootElem.classList.add('viewport');
            rootElem.style.width = `${CANVAS_WIDTH}px`;
            rootElem.style.height = `${CANVAS_HEIGHT}px`;
            const rootChildren = CanvasRuntime.LayoutFeaturePipeline.collectRenderableChildElements(rootElem);
            if (rootChildren.length === 0) {
                throw new Error('Canvas 没有任何子组件，无法渲染预览');
            }
            for (let index = 0; index < rootChildren.length; index++) {
                const childElem = rootChildren[index];
                const logicalPath = CanvasRuntime.RenderDomCommon.appendLogicalPath('', childElem.getAttribute('name'));
                CanvasRenderPipeline.renderDomElement(childElem, work, `${index}`, logicalPath)();
            }
        }
    }
    CanvasRuntime.CanvasRenderPipeline = CanvasRenderPipeline;
})(CanvasRuntime || (CanvasRuntime = {}));
var CanvasRuntime;
(function (CanvasRuntime) {
    class CanvasRenderWork {
        tasks = [];
        images = new Map();
        add(task) {
            this.tasks.push(task);
        }
        loadImage(url) {
            const existing = this.images.get(url);
            if (existing !== undefined)
                return existing;
            const image = new Image();
            image.src = url;
            const decoded = image.decode().then(() => image, (cause) => {
                throw new Error(`Canvas 图像解码失败: ${url.startsWith('data:') ? url.split(',', 1)[0] : url}`, { cause });
            });
            this.images.set(url, decoded);
            return decoded;
        }
        async finish() {
            const results = await Promise.allSettled(this.tasks.map(async (task) => task()));
            const failures = results.filter((result) => result.status === 'rejected');
            if (failures.length === 1)
                throw failures[0].reason;
            if (failures.length > 1) {
                throw new AggregateError(failures.map(failure => failure.reason), failures.map(failure => String(failure.reason)).join('\n'));
            }
        }
    }
    CanvasRuntime.CanvasRenderWork = CanvasRenderWork;
})(CanvasRuntime || (CanvasRuntime = {}));
window.CanvasLayoutEngine = (() => {
    let inFlight;
    return {
        render() {
            inFlight ??= (async () => {
                document.documentElement.dataset.renderStatus = 'pending';
                try {
                    await CanvasRuntime.RichTextParser.loadRequiredFonts();
                    const work = new CanvasRuntime.CanvasRenderWork();
                    CanvasRuntime.CanvasRenderPipeline.renderCanvasFromDom(work);
                    await work.finish();
                    await document.fonts.ready;
                    document.documentElement.dataset.renderStatus = 'complete';
                }
                catch (error) {
                    document.documentElement.dataset.renderStatus = 'error';
                    CanvasRenderEntry.reportCanvasPreviewError('render', error);
                    CanvasRenderEntry.renderCanvasError(error);
                    throw error;
                }
                finally {
                    inFlight = undefined;
                }
            })();
            return inFlight;
        }
    };
})();
window.CanvasLayoutEngine.initialRender = window.CanvasLayoutEngine.render();
