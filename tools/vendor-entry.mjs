// Only what the game uses, so the bundle stays small enough to cache offline.
export {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Group, Object3D, Mesh, InstancedMesh, Points, Sprite, LineSegments,
  BufferGeometry, BufferAttribute, InstancedBufferGeometry, InstancedBufferAttribute, Float32BufferAttribute, InterleavedBuffer, InterleavedBufferAttribute,
  PlaneGeometry, BoxGeometry, SphereGeometry, CylinderGeometry, LatheGeometry, ConeGeometry, TorusGeometry, CircleGeometry, RingGeometry, IcosahedronGeometry, ExtrudeGeometry, Shape, Path,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, MeshDepthMaterial, ShaderMaterial, RawShaderMaterial, PointsMaterial, SpriteMaterial,
  SpotLight, PointLight, DirectionalLight, HemisphereLight, AmbientLight, WebGLRenderTarget, WebGLCubeRenderTarget, CubeCamera, PMREMGenerator,
  Texture, DataTexture, CanvasTexture, DepthTexture, Color, Vector2, Vector3, Vector4, Matrix3, Matrix4, Quaternion, Euler, Raycaster, Plane, Ray, Sphere, Box3, MathUtils, Uniform,
  FogExp2, ACESFilmicToneMapping, NoToneMapping, SRGBColorSpace, LinearSRGBColorSpace, NoColorSpace,
  HalfFloatType, UnsignedByteType, UnsignedIntType, FloatType, RGBAFormat, RedFormat, DepthFormat, LinearFilter, NearestFilter, LinearMipmapLinearFilter, RepeatWrapping, ClampToEdgeWrapping, MirroredRepeatWrapping,
  AdditiveBlending, NormalBlending, CustomBlending, MultiplyBlending, NoBlending, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, ZeroFactor, DoubleSide, BackSide, FrontSide,
  PCFShadowMap, PCFSoftShadowMap, VSMShadowMap, BasicShadowMap, DynamicDrawUsage, StaticDrawUsage, GLSL3
} from 'three';
export { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export { MeshoptDecoder } from 'meshoptimizer/decoder';
